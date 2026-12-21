'use strict';
const {
  app, BrowserWindow, ipcMain, screen, Notification, Tray, Menu, globalShortcut,
  dialog, shell, powerMonitor, nativeImage, protocol, net, session, systemPreferences,
} = require('electron');
const { pathToFileURL } = require('url');
const path = require('path');
const fs = require('fs');
const Store = require('./src/store');
const organizer = require('./src/organizer');
const folderIcons = require('./src/folder-icons');
const apps = require('./src/apps');
const { parseCommand } = require('./src/parser');
const { wordsToNumbers, dayKey, streak, formatWhen, uid, capitalize, norm } = require('./src/util');
const h12 = () => store.data.settings.clockFormat !== '24';

// Actualizaciones automáticas desde las versiones publicadas en GitHub (solo en la app instalada)
let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch { /* en desarrollo puede faltar */ }

if (process.env.AIVOT_DATA_DIR) app.setPath('userData', process.env.AIVOT_DATA_DIR);
if (!app.requestSingleInstanceLock()) app.quit();
// El modelo de voz se sirve a la app con este esquema propio (solo ese archivo)
protocol.registerSchemesAsPrivileged([{ scheme: 'aivot-model', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

const DEFAULTS = {
  tasks: [],
  reminders: [],
  habits: [{ id: 'agua', name: 'Tomar agua', goal: 8, log: {} }],
  focusLog: {},
  undo: [],
  playlist: [],
  settings: {
    musicWithFocus: false,
    musicVolume: 0.6,
    organizeDir: null,
    autoHide: true,
    autoBreak: true,
    launchAtLogin: false,
    mascotVisible: true,
    mascotPos: null,
    notchClock: true,
    clockFormat: '12',
    voice: false,
    onboarded: false,
    folderIcons: true,
    focusGoal: 50,
  },
};

const MASCOT_W = 170;
const MASCOT_H = 232;
const PANEL_W = 460;
const PANEL_H = 620;

let store, mascot, panel, tray;
let dialogOpen = false;
const timer = { mode: 'idle', duration: 0, endsAt: 0, remaining: 0, paused: false, startedAt: 0 };
let flash = null;
let music = { playing: false, title: '' };
let listening = false;
const AUDIO_EXT = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac', 'webm'];

/* ---------- Ventanas ---------- */

function createMascot() {
  const wa = screen.getPrimaryDisplay().workArea;
  const pos = store.data.settings.mascotPos || { x: Math.round(wa.x + wa.width / 2 - MASCOT_W / 2), y: wa.y };
  mascot = new BrowserWindow({
    width: MASCOT_W, height: MASCOT_H, x: pos.x, y: pos.y,
    transparent: true, frame: false, resizable: false, movable: true,
    alwaysOnTop: true, skipTaskbar: true, hasShadow: false, fullscreenable: false,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  mascot.setAlwaysOnTop(true, 'floating');
  mascot.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mascot.setIgnoreMouseEvents(true, { forward: true });
  mascot.loadFile(path.join(__dirname, 'renderer', 'mascot.html'));
  mascot.webContents.on('will-navigate', (e) => e.preventDefault());
  mascot.once('ready-to-show', () => { if (store.data.settings.mascotVisible) mascot.showInactive(); });
}

function createPanel() {
  panel = new BrowserWindow({
    width: PANEL_W, height: PANEL_H, show: false, frame: false, resizable: false,
    alwaysOnTop: true, skipTaskbar: true, fullscreenable: false, backgroundColor: '#081226',
    title: 'AIVOT',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  panel.loadFile(path.join(__dirname, 'renderer', 'panel.html'));
  // Soltar archivos sobre la ventana no debe abrirlos como página
  panel.webContents.on('will-navigate', (e) => e.preventDefault());
  panel.on('blur', () => {
    if (store.data.settings.autoHide && !dialogOpen && store.data.settings.onboarded) panel.hide();
  });
}

function placePanel() {
  const mb = mascot.getBounds();
  const disp = screen.getDisplayMatching(mb).workArea;
  let x = Math.round(mb.x + mb.width / 2 - PANEL_W / 2);
  let y = mb.y + mb.height - 10;
  if (y + PANEL_H > disp.y + disp.height) y = Math.max(disp.y, mb.y - PANEL_H + 20);
  x = Math.min(Math.max(x, disp.x + 8), disp.x + disp.width - PANEL_W - 8);
  panel.setPosition(x, y);
}

function showPanel(tab) {
  if (!mascot.isVisible()) placePanelCenter();
  else placePanel();
  panel.show();
  panel.focus();
  sendState();
  if (tab) panel.webContents.send('goto', tab);
}

function placePanelCenter() {
  const wa = screen.getPrimaryDisplay().workArea;
  panel.setPosition(Math.round(wa.x + wa.width / 2 - PANEL_W / 2), wa.y + 60);
}

function togglePanel() {
  if (panel.isVisible()) panel.hide();
  else showPanel();
}

/* ---------- Estado ---------- */

function expr() {
  const now = Date.now();
  if (listening) return 'listen';
  if (flash && flash.until > now) return flash.expr;
  if (timer.mode === 'focus') return timer.paused ? 'normal' : 'focus';
  if (timer.mode === 'break') return 'happy';
  if (music.playing) return 'music';
  try {
    if (powerMonitor.getSystemIdleTime() > 300) return 'sleep';
  } catch { /* algunas plataformas no lo soportan */ }
  return 'normal';
}

function setFlash(e, ms) {
  flash = { expr: e, until: Date.now() + ms };
  broadcast('tick', tickData());
}

function tickData() {
  return { timer: { ...timer }, expr: expr(), now: Date.now() };
}

function stateData() {
  const d = store.data;
  const today = dayKey();
  const now = new Date();
  return {
    timer: { ...timer },
    tasks: d.tasks,
    reminders: d.reminders
      .filter((r) => !r.done)
      .sort((a, b) => a.at - b.at)
      .map((r) => ({ ...r, when: formatWhen(r.at, now, h12()) })),
    habits: d.habits.map((h) => ({ ...h, today: h.log[today] || 0, streak: streak(h.log, h.goal, now) })),
    focus: {
      today: d.focusLog[today] || 0,
      goal: d.settings.focusGoal,
      streak: streak(d.focusLog, 25, now),
      week: lastDays(7).map((k) => ({ day: k, min: d.focusLog[k] || 0 })),
    },
    settings: { ...d.settings, organizeDir: organizeDir() },
    undo: d.undo.map((u) => ({ id: u.id, at: u.at, moved: u.moved, dir: u.dir })),
    playlist: d.playlist.map((p) => ({ path: p, name: path.basename(p, path.extname(p)), url: pathToFileURL(p).href })),
    platform: process.platform,
    version: app.getVersion(),
    icons: folderIcons.ICONS.map((i) => ({ id: i.id, name: i.name })),
  };
}

function lastDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    out.push(dayKey(d));
  }
  return out;
}

function organizeDir() {
  return store.data.settings.organizeDir || app.getPath('desktop');
}

function broadcast(ch, data) {
  for (const w of [mascot, panel]) if (w && !w.isDestroyed()) w.webContents.send(ch, data);
}

function player(cmd, arg) {
  if (panel && !panel.isDestroyed()) panel.webContents.send('player', { cmd, arg });
}

function sendState() {
  broadcast('state', stateData());
}

function changed() {
  store.save();
  sendState();
  updateTray();
}

/* ---------- Temporizador ---------- */

function startTimer(mode, minutes) {
  if (timer.mode === 'focus') logFocus();
  timer.mode = mode;
  timer.duration = minutes * 60000;
  timer.startedAt = Date.now();
  timer.endsAt = Date.now() + timer.duration;
  timer.remaining = timer.duration;
  timer.paused = false;
  timer.counted = 0;
  flash = null;
  if (store.data.settings.musicWithFocus) player(mode === 'focus' ? 'play' : 'pause');
  changed();
}

function pauseTimer() {
  if (timer.mode === 'idle' || timer.paused) return;
  timer.remaining = timer.endsAt - Date.now();
  timer.paused = true;
  changed();
}

function resumeTimer() {
  if (timer.mode === 'idle' || !timer.paused) return;
  timer.endsAt = Date.now() + timer.remaining;
  timer.paused = false;
  changed();
}

/** Suma al registro los minutos de foco cumplidos que aún no se contaron. */
function logFocus() {
  const left = timer.paused ? timer.remaining : Math.max(0, timer.endsAt - Date.now());
  const elapsedMin = Math.floor((timer.duration - left) / 60000);
  const add = elapsedMin - (timer.counted || 0);
  if (add > 0) {
    const k = dayKey();
    store.data.focusLog[k] = (store.data.focusLog[k] || 0) + add;
    timer.counted = elapsedMin;
  }
}

function stopTimer() {
  if (timer.mode === 'focus') logFocus();
  if (store.data.settings.musicWithFocus) player('pause');
  timer.mode = 'idle';
  timer.paused = false;
  changed();
}

function timerDone() {
  const wasFocus = timer.mode === 'focus';
  const mins = Math.round(timer.duration / 60000);
  if (wasFocus) {
    logFocus();
    timer.mode = 'idle';
    if (store.data.settings.musicWithFocus && !store.data.settings.autoBreak) player('pause');
    setFlash('celebrate', 8000);
    const today = store.data.focusLog[dayKey()] || 0;
    notify('¡Foco cumplido! 🎉', `${mins} min de concentración. Hoy llevas ${today} min.${store.data.settings.autoBreak ? ' Ahora, 5 min de pausa.' : ''}`);
    if (store.data.settings.autoBreak) return startTimer('break', 5);
  } else {
    timer.mode = 'idle';
    if (store.data.settings.musicWithFocus) player('pause');
    setFlash('alert', 6000);
    notify('Pausa terminada', '¿Seguimos? Dile «foco 25» a AIVOT.');
  }
  changed();
}

/* ---------- Recordatorios ---------- */

function checkReminders() {
  const now = Date.now();
  let any = false;
  for (const r of store.data.reminders) {
    if (r.done || r.at > now) continue;
    notify('AIVOT te recuerda', r.text);
    if (r.repeat === 'daily') {
      while (r.at <= now) r.at += 86400000;
    } else {
      r.done = true;
    }
    any = true;
  }
  if (any) {
    store.data.reminders = store.data.reminders.filter((r) => !r.done || r.at > now - 7 * 86400000);
    setFlash('alert', 8000);
    changed();
  }
}

function notify(title, body) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: path.join(__dirname, 'assets', 'icon.png') });
  n.on('click', () => showPanel());
  n.show();
}

/* ---------- Órdenes en lenguaje natural ---------- */

function findHabit(name) {
  const q = norm(name).replace(/^(?:tomar|hacer)\s+/, '');
  return store.data.habits.find((h) => norm(h.name).includes(q) || q.includes(norm(h.name)));
}

function incHabit(h, amount) {
  const k = dayKey();
  h.log[k] = Math.max(0, (h.log[k] || 0) + amount);
  if (amount > 0 && h.log[k] >= h.goal && h.log[k] - amount < h.goal) setFlash('celebrate', 5000);
  else if (amount > 0) setFlash('happy', 2500);
}

const HELP = [
  '«recuérdame llamar a Flor a las 6 p. m.» (también entiende «a las 18»)',
  '«recuérdame sacar la pizza en 20 minutos»',
  '«recuérdame tomar agua todos los días a las 10»',
  '«foco de 40 minutos» · «pausa 5» · «detener»',
  '«tengo que llamar al contador» (tarea)',
  '«tomé un vaso de agua» · «nuevo hábito leer 20 páginas»',
  '«ordena el escritorio» · «ordena mis descargas»',
  '«pon lluvia» · «pon música» · «siguiente canción» · «pausa la música»',
  '«foco de 50 con lluvia»',
  '«abre spotify y word» · «abre youtube» · «abre mis descargas»',
];

// Único enlace externo que abre la app
const WEB = { home: 'https://aivaacademia.com/?utm_source=aivot-desk&utm_medium=app' };

// Los iconos se leen desde fuera del paquete asar, porque macOS y Linux necesitan un archivo real
const ICONS_DIR = path.join(__dirname, 'assets', 'folders').replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);

async function pickFolder(title) {
  dialogOpen = true;
  try {
    const r = await dialog.showOpenDialog(panel, { title, defaultPath: organizeDir(), properties: ['openDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  } finally {
    dialogOpen = false;
    panel.focus();
  }
}

/** Pone los iconos de AIVOT a las carpetas que creó el organizador (sin bloquear la app). */
function iconsForOrganized(rec) {
  const cats = new Set(rec.moves.map((m) => path.dirname(m.to)));
  const jobs = [...cats].map((d) => folderIcons.setIcon(d, folderIcons.CATEGORY_ICON[path.basename(d)] || 'otros', ICONS_DIR));
  jobs.push(folderIcons.setIcon(path.join(rec.dir, organizer.TARGET), 'aivot', ICONS_DIR));
  Promise.allSettled(jobs).then((r) => {
    const bad = r.filter((x) => x.status === 'rejected');
    if (bad.length) console.warn('Iconos de carpeta:', bad.map((b) => b.reason.message).join('; '));
  });
}

const AMBIENT_NAMES = { rain: 'lluvia', brown: 'ruido marrón', white: 'ruido blanco' };

function setOrganizeDir(dir) {
  try {
    if (!fs.statSync(dir).isDirectory()) return false;
  } catch {
    return false;
  }
  store.data.settings.organizeDir = dir;
  changed();
  return true;
}

/** Busca audios en una lista de archivos y carpetas (hasta 3 niveles). */
function collectAudio(paths, depth = 0, out = []) {
  for (const p of paths) {
    let st;
    try { st = fs.statSync(p); } catch { continue; }
    if (st.isDirectory() && depth < 3) {
      let names = [];
      try { names = fs.readdirSync(p).filter((n) => !n.startsWith('.')).sort((a, b) => a.localeCompare(b, 'es', { numeric: true })); } catch { /* sin permiso */ }
      collectAudio(names.map((n) => path.join(p, n)), depth + 1, out);
    } else if (st.isFile() && AUDIO_EXT.includes(path.extname(p).slice(1).toLowerCase())) {
      out.push(p);
    }
  }
  return out;
}

function addMusic(paths) {
  const found = collectAudio(paths);
  const set = new Set(store.data.playlist);
  let added = 0;
  for (const f of found) if (!set.has(f) && set.size < 1000) { set.add(f); store.data.playlist.push(f); added++; }
  changed();
  return added;
}

// Errores típicos del reconocimiento de voz que no cambian el sentido
function voiceFix(t) {
  return wordsToNumbers(t)
    .replace(/^(?:focos|foto|fotos|poco|loco|joco|toco|fuego) (de|por) (\d+)/i, 'foco $1 $2')
    .replace(/^(?:foto|poco|loco)$/i, 'foco');
}

function runCommand(text, voice = false) {
  if (voice) text = voiceFix(text);
  const c = parseCommand(text, new Date());
  const d = store.data;
  if (voice && c.type === 'task' && c.fallback) {
    return { ok: false, message: `Entendí «${text}», pero no sé qué hacer con eso. Inténtalo de nuevo, o di «anota …» para guardar una tarea.` };
  }
  switch (c.type) {
    case 'empty':
      return { ok: false, message: 'Escríbeme algo. Prueba «ayuda».' };
    case 'help':
      return { ok: true, message: 'Puedo hacer esto:\n' + HELP.join('\n') };
    case 'reminder':
      d.reminders.push({ id: uid(), text: c.text, at: c.at, repeat: c.repeat, done: false });
      setFlash('happy', 2500);
      changed();
      return { ok: true, message: `Listo. Te recuerdo «${c.text}» ${c.repeat === 'daily' ? 'todos los días ' + formatWhen(c.at, new Date(c.at), h12()).replace(/^hoy /, '') : formatWhen(c.at, new Date(), h12())}.`.replace('..', '.'), tab: 'avisos' };
    case 'needTime':
      return { ok: false, message: `¿Para cuándo te recuerdo «${c.text}»? Ej.: «… a las 6 p. m.», «… mañana a las 9» o «… en 20 minutos».` };
    case 'focus':
      startTimer('focus', c.minutes);
      if (c.music) player('play', typeof c.music === 'string' ? c.music : null);
      return { ok: true, message: `¡A concentrarse! Foco de ${c.minutes} min${c.music ? ', con música' : ''}. Yo cuido el tiempo.`, tab: 'hoy' };
    case 'musicPlay':
      player('play', c.ambient || 'music');
      return { ok: true, message: c.ambient ? `Poniendo ${AMBIENT_NAMES[c.ambient]} 🎧` : '¡Dale play! 🎧' };
    case 'musicPause':
      player('pause');
      return { ok: true, message: 'Música en pausa.' };
    case 'musicNext':
      player('next');
      return { ok: true, message: 'Siguiente ⏭' };
    case 'musicPrev':
      player('prev');
      return { ok: true, message: 'Anterior ⏮' };
    case 'break':
      startTimer('break', c.minutes);
      return { ok: true, message: `Pausa de ${c.minutes} min. Estira, toma agua, respira.`, tab: 'hoy' };
    case 'stop':
      if (timer.mode === 'idle') return { ok: false, message: 'No hay ningún temporizador en marcha.' };
      stopTimer();
      return { ok: true, message: 'Temporizador detenido.' };
    case 'pause':
      pauseTimer();
      return { ok: true, message: 'En pausa. Dime «seguir» cuando quieras.' };
    case 'resume':
      resumeTimer();
      return { ok: true, message: '¡Seguimos!' };
    case 'task':
      if (!c.text) return { ok: false, message: '¿Qué tarea anoto?' };
      d.tasks.unshift({ id: uid(), text: c.text, done: false, at: Date.now() });
      setFlash('happy', 2000);
      changed();
      return { ok: true, message: c.fallback ? `Lo anoté como tarea: «${c.text}». (Escribe «ayuda» para ver qué más puedo hacer.)` : `Anotado en tareas: «${c.text}».`, tab: 'tareas' };
    case 'habitNew': {
      const ex = findHabit(c.name);
      if (ex) { ex.goal = c.goal; changed(); return { ok: true, message: `Meta de «${ex.name}» actualizada: ${c.goal} al día.`, tab: 'habitos' }; }
      d.habits.push({ id: uid(), name: c.name, goal: c.goal, log: {} });
      changed();
      return { ok: true, message: `Nuevo hábito: «${c.name}», ${c.goal} al día. Te ayudo con la racha 🔥`, tab: 'habitos' };
    }
    case 'habitInc': {
      let h = findHabit(c.name);
      if (!h && /agua/.test(norm(c.name))) {
        h = { id: uid(), name: 'Tomar agua', goal: 8, log: {} };
        d.habits.push(h);
      }
      if (!h) return { ok: false, message: `No tengo un hábito «${c.name}». Créalo con «nuevo hábito ${c.name}».` };
      incHabit(h, c.amount);
      changed();
      return { ok: true, message: `${h.name}: ${h.log[dayKey()]}/${h.goal} hoy.`, tab: 'habitos' };
    }
    case 'open':
      return openApps(c.names);
    case 'organize':
      if (c.target) setOrganizeDir(app.getPath(c.target));
      return { ok: true, message: `Mira lo que puedo ordenar en «${path.basename(organizeDir())}». No borro nada y puedes deshacer.`, tab: 'ordenar', action: 'preview' };
    default:
      return { ok: false, message: 'No te entendí. Escribe «ayuda».' };
  }
}

async function openApps(names) {
  const { opened, missing } = await apps.openByName(names, { shell, getPath: (k) => app.getPath(k) });
  const list = (a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : a[0];
  if (opened.length) setFlash('happy', 2000);
  const parts = [];
  if (opened.length) parts.push(`Abriendo ${list(opened.map((t) => t.kind === 'site' ? `${t.name} en el navegador` : t.name))} 🚀`);
  if (missing.length) parts.push(`No encontré ${list(missing.map((m) => `«${m}»`))} en tu computadora. Prueba con el nombre tal como aparece en tu lista de aplicaciones.`);
  return { ok: opened.length > 0, message: parts.join(' ') };
}

/* ---------- Voz (sin internet, con Vosk) ---------- */
const VOICE = {
  file: 'vosk-model-small-es-0.42.tar.gz',
  url: 'https://github.com/AIVAacademia/aivot-desk/releases/download/modelo-voz-es/vosk-model-small-es-0.42.tar.gz',
  sha256: '5dbb5ded61e1260c6bad090de627567d2fa8d1ae58002e943c78705c4e2229be',
};
const voiceDir = () => path.join(app.getPath('userData'), 'voz');
const voiceFile = () => path.join(voiceDir(), VOICE.file);
const voiceReady = () => fs.existsSync(voiceFile());
let voiceDownload = null;

function downloadVoice() {
  if (voiceDownload) return voiceDownload;
  voiceDownload = (async () => {
    fs.mkdirSync(voiceDir(), { recursive: true });
    const tmp = voiceFile() + '.part';
    const res = await net.fetch(VOICE.url);
    if (!res.ok) throw new Error(`no pude descargarla (error ${res.status})`);
    const total = Number(res.headers.get('content-length')) || 0;
    const hash = require('crypto').createHash('sha256');
    const out = fs.createWriteStream(tmp);
    let got = 0, lastSent = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      hash.update(value);
      got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
      if (Date.now() - lastSent > 200 && panel) { lastSent = Date.now(); panel.webContents.send('voice', { cmd: 'progress', got, total }); }
    }
    await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
    if (hash.digest('hex') !== VOICE.sha256) { fs.rmSync(tmp, { force: true }); throw new Error('el archivo llegó dañado, inténtalo de nuevo'); }
    fs.renameSync(tmp, voiceFile());
    store.data.settings.voice = true;
    changed();
    return true;
  })().finally(() => { voiceDownload = null; });
  return voiceDownload;
}

async function micAllowed() {
  if (process.platform !== 'darwin') return true;
  try {
    if (systemPreferences.getMediaAccessStatus('microphone') === 'granted') return true;
    return await systemPreferences.askForMediaAccess('microphone');
  } catch { return true; }
}

async function voiceStart(from) {
  if (!voiceReady() || !store.data.settings.voice) {
    showPanel('ajustes');
    panel.webContents.send('voice', { cmd: 'setup' });
    return false;
  }
  if (!(await micAllowed())) {
    showPanel();
    panel.webContents.send('voice', { cmd: 'denied' });
    return false;
  }
  listening = true;
  broadcast('tick', tickData());
  panel.webContents.send('voice', { cmd: 'start', from });
  return true;
}

function voiceStop() {
  if (!listening) return;
  listening = false;
  broadcast('tick', tickData());
  panel.webContents.send('voice', { cmd: 'stop' });
}

function setupVoice() {
  protocol.handle('aivot-model', () => (voiceReady() ? net.fetch(pathToFileURL(voiceFile()).toString()) : new Response('', { status: 404 })));
  const ours = (wc) => wc && panel && !panel.isDestroyed() && wc.id === panel.webContents.id;
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => {
    cb(perm === 'media' && ours(wc) && !(details.mediaTypes || []).includes('video'));
  });
  session.defaultSession.setPermissionCheckHandler((wc, perm) => perm === 'media' && ours(wc));
}

/* ---------- IPC ---------- */

function handlers() {
  const h = (ch, fn) => ipcMain.handle(ch, (_e, ...a) => fn(...a));
  h('state', () => stateData());
  h('command', (text, opts) => { const t = String(text || '').slice(0, 500); return runCommand(t, !!(opts && opts.voice)); });

  h('voice:status', () => ({ ready: voiceReady(), on: !!store.data.settings.voice, downloading: !!voiceDownload }));
  h('voice:download', async () => {
    try { await downloadVoice(); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
  });
  h('voice:start', (from) => voiceStart(from === 'mascot' ? 'mascot' : 'panel'));
  h('voice:stop', voiceStop);
  h('voice:end', () => { if (listening) { listening = false; broadcast('tick', tickData()); } });
  h('voice:show', () => showPanel());

  h('timer:start', (mode, minutes) => startTimer(mode === 'break' ? 'break' : 'focus', Math.max(1, Math.min(180, Number(minutes) || 25))));
  h('timer:pause', pauseTimer);
  h('timer:resume', resumeTimer);
  h('timer:stop', stopTimer);

  h('task:add', (text) => { const t = capitalize(String(text).trim()); if (t) { store.data.tasks.unshift({ id: uid(), text: t, done: false, at: Date.now() }); changed(); } });
  h('task:toggle', (id) => {
    const t = store.data.tasks.find((x) => x.id === id);
    if (!t) return;
    t.done = !t.done;
    t.doneAt = t.done ? Date.now() : null;
    if (t.done) setFlash(store.data.tasks.every((x) => x.done) ? 'celebrate' : 'happy', 2500);
    changed();
  });
  h('task:delete', (id) => { store.data.tasks = store.data.tasks.filter((x) => x.id !== id); changed(); });
  h('task:clearDone', () => { store.data.tasks = store.data.tasks.filter((x) => !x.done); changed(); });

  h('reminder:delete', (id) => { store.data.reminders = store.data.reminders.filter((x) => x.id !== id); changed(); });

  h('habit:inc', (id, amount) => { const x = store.data.habits.find((y) => y.id === id); if (x) { incHabit(x, amount); changed(); } });
  h('habit:add', (name, goal) => {
    const n = capitalize(String(name).trim());
    if (n) { store.data.habits.push({ id: uid(), name: n, goal: Math.max(1, Math.min(100, Number(goal) || 1)), log: {} }); changed(); }
  });
  h('habit:delete', (id) => { store.data.habits = store.data.habits.filter((x) => x.id !== id); changed(); });

  h('org:choose', async () => {
    dialogOpen = true;
    try {
      const r = await dialog.showOpenDialog(panel, { title: 'Carpeta que AIVOT ordenará', defaultPath: organizeDir(), properties: ['openDirectory'] });
      if (!r.canceled && r.filePaths[0]) { store.data.settings.organizeDir = r.filePaths[0]; changed(); }
    } finally {
      dialogOpen = false;
      panel.focus();
    }
  });
  h('org:preview', () => {
    try {
      const p = organizer.plan(organizeDir());
      return { ok: true, dir: p.dir, total: p.total, groups: p.groups };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  h('org:apply', () => {
    const rec = organizer.apply(organizeDir());
    if (rec.moved && store.data.settings.folderIcons) iconsForOrganized(rec);
    if (rec.moved) {
      store.data.undo.unshift({ id: uid(), ...rec });
      store.data.undo = store.data.undo.slice(0, 10);
      setFlash('celebrate', 5000);
      changed();
    }
    return { moved: rec.moved, errors: rec.errors };
  });
  h('org:undo', (id) => {
    const rec = store.data.undo.find((u) => u.id === id);
    if (!rec) return { restored: 0, errors: [] };
    const r = organizer.undo(rec);
    store.data.undo = store.data.undo.filter((u) => u.id !== id);
    changed();
    return r;
  });
  h('org:open', () => shell.openPath(path.join(organizeDir(), organizer.TARGET)).then((e) => (e ? shell.openPath(organizeDir()) : null)));

  h('settings:set', (key, value) => {
    if (!['autoHide', 'autoBreak', 'launchAtLogin', 'focusGoal', 'musicWithFocus', 'musicVolume', 'folderIcons', 'notchClock', 'clockFormat', 'voice'].includes(key)) return;
    if (key === 'voice' && value && !voiceReady()) return;
    if (key === 'clockFormat' && value !== '12' && value !== '24') return;
    store.data.settings[key] = value;
    if (key === 'launchAtLogin') app.setLoginItemSettings({ openAtLogin: !!value });
    if (key === 'musicVolume') return store.save();
    changed();
  });

  h('icons:apply', async (id) => {
    const dir = await pickFolder(`Carpeta para el icono «${(folderIcons.BY_ID[id] || {}).name || ''}»`);
    if (!dir) return { canceled: true };
    try {
      await folderIcons.setIcon(dir, id, ICONS_DIR);
      setFlash('happy', 2500);
      return { ok: true, dir: path.basename(dir) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  h('icons:remove', async () => {
    const dir = await pickFolder('Carpeta a la que quitarle el icono');
    if (!dir) return { canceled: true };
    try {
      await folderIcons.removeIcon(dir);
      return { ok: true, dir: path.basename(dir) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  h('org:setDir', (where) => {
    const dir = ['desktop', 'downloads', 'documents'].includes(where) ? app.getPath(where) : String(where || '');
    return setOrganizeDir(dir);
  });

  h('music:state', (st) => {
    music = { playing: !!(st && st.playing), title: String((st && st.title) || '').slice(0, 200) };
    broadcast('tick', tickData());
    updateTray();
  });
  h('music:pick', async (kind) => {
    dialogOpen = true;
    try {
      const r = await dialog.showOpenDialog(panel, kind === 'folder'
        ? { title: 'Carpeta con tu música', properties: ['openDirectory'] }
        : { title: 'Elige canciones', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Audio', extensions: AUDIO_EXT }] });
      return r.canceled ? 0 : addMusic(r.filePaths);
    } finally {
      dialogOpen = false;
      panel.focus();
    }
  });
  h('music:add', (paths) => addMusic((Array.isArray(paths) ? paths : []).map(String)));
  h('music:remove', (p) => { store.data.playlist = store.data.playlist.filter((x) => x !== p); changed(); });
  h('music:clear', () => { store.data.playlist = []; changed(); });

  h('onboard:done', (opts) => {
    store.data.settings.onboarded = true;
    const auto = !!(opts && opts.launchAtLogin);
    store.data.settings.launchAtLogin = auto;
    app.setLoginItemSettings({ openAtLogin: auto });
    setFlash('happy', 3000);
    changed();
  });
  h('open:web', (where) => shell.openExternal(WEB[where] || WEB.home));

  h('panel:toggle', togglePanel);
  h('panel:hide', () => panel.hide());

  h('mascot:drag', ({ dx, dy }) => {
    const [x, y] = mascot.getPosition();
    mascot.setPosition(Math.round(x + dx), Math.round(y + dy));
    if (panel.isVisible()) placePanel();
  });
  h('mascot:dragEnd', () => {
    const [x, y] = mascot.getPosition();
    store.data.settings.mascotPos = { x, y };
    store.save();
  });
  h('mascot:ignore', (ignore) => mascot.setIgnoreMouseEvents(!!ignore, { forward: true }));
  h('mascot:menu', () => mascotMenu().popup({ window: mascot }));
  h('mascot:toggle', toggleMascot);
  h('app:quit', () => app.quit());
}

function toggleMascot() {
  const v = !mascot.isVisible();
  if (v) mascot.showInactive();
  else mascot.hide();
  store.data.settings.mascotVisible = v;
  changed();
}

function resetMascot() {
  const wa = screen.getPrimaryDisplay().workArea;
  mascot.setPosition(Math.round(wa.x + wa.width / 2 - MASCOT_W / 2), wa.y);
  store.data.settings.mascotPos = null;
  store.save();
}

/* ---------- Bandeja y menú ---------- */

function mascotMenu() {
  return Menu.buildFromTemplate([
    { label: 'Abrir panel', click: () => showPanel() },
    { label: 'Foco de 25 min', click: () => startTimer('focus', 25) },
    { label: music.playing ? '⏸ Pausar música' : '▶ Poner música', click: () => player(music.playing ? 'pause' : 'play') },
    { label: 'Ordenar escritorio…', click: () => showPanel('ordenar') },
    { type: 'separator' },
    { label: 'Volver arriba al centro', click: resetMascot },
    { label: 'Visitar aivaacademia.com', click: () => shell.openExternal(WEB.home) },
    { label: mascot && mascot.isVisible() ? 'Ocultar a AIVOT' : 'Mostrar a AIVOT', click: toggleMascot },
    { type: 'separator' },
    { label: 'Salir', click: () => app.quit() },
  ]);
}

function updateTray() {
  if (!tray) return;
  const pending = store.data.tasks.filter((t) => !t.done).length;
  tray.setToolTip(`AIVOT · ${pending} tarea${pending === 1 ? '' : 's'} pendiente${pending === 1 ? '' : 's'}${music.playing ? ' · ♪ ' + music.title : ''}`);
  tray.setContextMenu(mascotMenu());
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png'));
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.on('click', () => showPanel());
  updateTray();
}

/* ---------- Arranque ---------- */

/** «AIVOT Desk --organize <carpeta>»: lo usa el menú «Ordenar con AIVOT» del clic derecho. */
function organizeArg(argv) {
  const i = argv.indexOf('--organize');
  return i >= 0 && argv[i + 1] ? argv[i + 1].replace(/^"|"$/g, '') : null;
}

function openOrganizer(dir) {
  if (setOrganizeDir(dir)) showPanel('ordenar');
  else showPanel();
}

app.on('second-instance', (_e, argv) => {
  const dir = organizeArg(argv);
  if (dir) openOrganizer(dir);
  else showPanel();
});

app.whenReady().then(() => {
  store = new Store(path.join(app.getPath('userData'), 'aivot.json'), DEFAULTS);
  if (process.platform === 'darwin' && app.dock) app.dock.hide();
  if (process.platform === 'win32') app.setAppUserModelId('com.aivaacademia.aivotdesk');

  handlers();
  setupVoice();
  createMascot();
  createPanel();
  createTray();

  const startDir = organizeArg(process.argv);
  if (startDir) panel.webContents.once('did-finish-load', () => openOrganizer(startDir));
  // Primera vez: AIVOT se presenta
  else if (!store.data.settings.onboarded) mascot.webContents.once('did-finish-load', () => setTimeout(() => showPanel(), 1200));

  globalShortcut.register('CommandOrControl+Shift+M', () => player('toggle'));
  globalShortcut.register('CommandOrControl+Shift+A', () => {
    if (panel.isVisible()) panel.hide();
    else showPanel();
    if (panel.isVisible()) panel.webContents.send('goto', 'focus-input');
  });

  setupUpdates();

  // Reloj principal: 4 veces por segundo
  setInterval(() => {
    if (timer.mode !== 'idle' && !timer.paused && Date.now() >= timer.endsAt) timerDone();
    broadcast('tick', tickData());
  }, 250);
  setInterval(checkReminders, 5000);
  checkReminders();

  // Los ojos siguen al cursor
  let last = '';
  setInterval(() => {
    if (!mascot.isVisible()) return;
    const p = screen.getCursorScreenPoint();
    const b = mascot.getBounds();
    const data = { dx: p.x - (b.x + b.width / 2), dy: p.y - (b.y + 80) };
    const key = data.dx + ',' + data.dy;
    if (key !== last) { last = key; mascot.webContents.send('cursor', data); }
  }, 40);

  // Al apagar o suspender, guarda el foco hecho
  powerMonitor.on('suspend', () => { if (timer.mode === 'focus') { logFocus(); store.flush(); } });
});

function setupUpdates() {
  if (!app.isPackaged || !autoUpdater) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', (info) => {
    notify('AIVOT tiene novedades ✨', `La versión ${info.version} ya está lista. Se instalará cuando cierres AIVOT.`);
  });
  autoUpdater.on('error', () => { /* sin internet o sin versiones nuevas: no molestamos */ });
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 15000);
  setInterval(check, 6 * 3600000);
}

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (store) {
    if (timer.mode === 'focus') logFocus();
    store.flush();
  }
});

app.on('window-all-closed', (e) => e.preventDefault());
