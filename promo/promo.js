/* Guion del video promocional. Todo se mueve con setTimeout/rAF para que la grabación
   (con reloj controlado por Playwright) sea cuadro a cuadro y sin saltos. */
const $ = (s) => document.querySelector(s);
const SCREEN = { x: 40, y: 430 };
const PANEL = { left: 122, top: 350, scale: 1.72 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  bounce: (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
};
function tween(ms, fn, e = ease.inOut) {
  return new Promise((res) => {
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      fn(e(k), k);
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}
const SFX = []; // momentos para la pista de sonido
const mark = (type) => SFX.push({ t: performance.now() - T0, type });
let T0 = 0;

/* ---------- Lógica real de la app (parser y utilidades), cargada tal cual ---------- */
const mods = {};
async function loadModule(name) {
  const code = await (await fetch(`../src/${name}.js`)).text();
  const module = { exports: {} };
  new Function('module', 'exports', 'require', code)(module, module.exports, (p) => mods[p.replace(/^.*\//, '').replace('.js', '')]);
  mods[name] = module.exports;
}

/* ---------- Estado simulado (mismo formato que main.js) ---------- */
let U, P;
const S = {
  timer: { mode: 'idle', duration: 0, endsAt: 0, remaining: 0, paused: false },
  tasks: [
    { id: 't1', text: 'Enviar la tarea de Excel', done: false },
    { id: 't2', text: 'Llamar al contador', done: false },
    { id: 't3', text: 'Comprar yerba', done: true },
  ],
  reminders: [],
  habits: [
    { id: 'agua', name: 'Tomar agua', goal: 8, log: {} },
    { id: 'leer', name: 'Leer', goal: 1, log: {} },
  ],
  focusLog: {},
  undo: [],
  playlist: [],
  settings: { organizeDir: 'C:\\Users\\Ana\\Desktop', autoHide: true, autoBreak: true, launchAtLogin: true, focusGoal: 90, onboarded: true, folderIcons: true, musicWithFocus: true, musicVolume: 0.6 },
};
let forced = null;
let musicOn = false;
let flash = null;

function seed() {
  const today = new Date();
  const mins = [55, 80, 0, 100, 75, 120, 25];
  for (let i = 6; i >= 0; i--) {
    const d = U.addDays(today, -i);
    S.focusLog[U.dayKey(d)] = mins[6 - i];
    S.habits[1].log[U.dayKey(d)] = i === 0 ? 0 : 1;
    S.habits[0].log[U.dayKey(d)] = i === 0 ? 2 : 8;
  }
}

function expr() {
  if (forced) return forced;
  if (flash && flash.until > Date.now()) return flash.expr;
  if (S.timer.mode === 'focus') return S.timer.paused ? 'normal' : 'focus';
  if (S.timer.mode === 'break') return 'happy';
  if (musicOn) return 'music';
  return 'normal';
}
const setFlash = (e, ms) => { flash = { expr: e, until: Date.now() + ms }; };

function stateData() {
  const today = U.dayKey();
  const now = new Date();
  return {
    timer: { ...S.timer },
    tasks: S.tasks,
    reminders: S.reminders.filter((r) => !r.done).sort((a, b) => a.at - b.at).map((r) => ({ ...r, when: U.formatWhen(r.at, now) })),
    habits: S.habits.map((h) => ({ ...h, today: h.log[today] || 0, streak: U.streak(h.log, h.goal, now) })),
    focus: {
      today: S.focusLog[today] || 0, goal: S.settings.focusGoal, streak: U.streak(S.focusLog, 25, now),
      week: Array.from({ length: 7 }, (_, i) => { const k = U.dayKey(U.addDays(now, i - 6)); return { day: k, min: S.focusLog[k] || 0 }; }),
    },
    settings: S.settings,
    undo: S.undo,
    playlist: S.playlist,
    version: '1.3.0',
    icons: ICONS,
    platform: 'win32',
  };
}

const L = {};
const bridge = {
  invoke: (ch, ...a) => Promise.resolve(handle(ch, ...a)),
  on: (ch, cb) => { (L[ch] ||= []).push(cb); },
  platform: 'win32',
};
window.makeMock = () => bridge;
const emit = (ch, d) => (L[ch] || []).forEach((f) => f(d));
const changed = () => emit('state', stateData());

function startTimer(mode, min) {
  Object.assign(S.timer, { mode, duration: min * 60000, endsAt: Date.now() + min * 60000, remaining: min * 60000, paused: false });
  changed();
}

const ICONS = [['aivot','AIVOT'],['imagenes','Imágenes'],['documentos','Documentos'],['videos','Videos'],['audio','Audio'],['comprimidos','Comprimidos'],['instaladores','Instaladores'],['codigo','Código'],['otros','Otros'],['trabajo','Trabajo'],['estudios','Estudios'],['proyectos','Proyectos'],['juegos','Juegos'],['favoritos','Favoritos'],['finanzas','Finanzas'],['personal','Personal']].map(([id, name]) => ({ id, name }));
const GROUPS = {
  Imágenes: ['captura 1.png', 'captura 2.png', 'foto perfil.jpg', 'meme.gif', 'logo final FINAL.png', 'IMG_2031.heic', 'fondo.webp', 'captura 3.png', 'diagrama.png', 'banner.jpg', 'IMG_2032.heic'],
  Documentos: ['tarea final.docx', 'notas.txt', 'presupuesto.xlsx', 'CV 2026.pdf', 'contrato.pdf', 'resumen clase.docx', 'boleta.pdf', 'lista.xlsx', 'guía.pdf', 'apuntes.md'],
  Videos: ['clase-excel.mp4', 'tutorial.mov', 'reel.mp4', 'grabación.mkv', 'demo.mp4'],
  Audio: ['canción.mp3', 'nota de voz.m4a', 'podcast.mp3'],
  Comprimidos: ['proyecto.zip', 'fotos viaje.rar', 'backup.7z', 'plantillas.zip'],
  Instaladores: ['setup.exe', 'zoom.msi'],
  Código: ['script.py', 'index.html', 'datos.json'],
};
function handle(ch, ...a) {
  switch (ch) {
    case 'state': return stateData();
    case 'command': return runCommand(a[0]);
    case 'timer:start': return startTimer(a[0], a[1]);
    case 'timer:stop': S.timer.mode = 'idle'; return changed();
    case 'org:preview': return { ok: true, dir: S.settings.organizeDir, total: 40, groups: GROUPS };
    case 'org:apply':
      S.undo.unshift({ id: 'u1', at: Date.now(), moved: 40, dir: S.settings.organizeDir });
      setFlash('celebrate', 3000);
      changed();
      return { moved: 40, errors: [] };
    default: return null;
  }
}

function runCommand(text) {
  const c = P.parseCommand(text, new Date());
  switch (c.type) {
    case 'reminder':
      S.reminders.push({ id: 'r' + S.reminders.length, text: c.text, at: c.at, repeat: c.repeat, done: false });
      setFlash('happy', 2500); changed();
      return { ok: true, message: `Listo. Te recuerdo «${c.text}» ${U.formatWhen(c.at)}.`, tab: 'avisos' };
    case 'focus':
      startTimer('focus', c.minutes);
      return { ok: true, message: `¡A concentrarse! Foco de ${c.minutes} min. Yo cuido el tiempo.`, tab: 'hoy' };
    case 'habitInc': {
      const h = S.habits[0];
      const k = U.dayKey();
      h.log[k] = (h.log[k] || 0) + c.amount;
      setFlash('happy', 2500); changed();
      return { ok: true, message: `${h.name}: ${h.log[k]}/${h.goal} hoy. 💧`, tab: 'habitos' };
    }
    case 'musicPlay':
      musicOn = true;
      emit('player', { cmd: 'play', arg: c.ambient || 'music' });
      changed();
      return { ok: true, message: 'Poniendo lluvia 🎧' };
    case 'organize':
      return { ok: true, message: 'Mira lo que puedo ordenar. No borro nada y puedes deshacer.', tab: 'ordenar', action: 'preview' };
    default:
      return { ok: true, message: 'Listo.' };
  }
}

/* ---------- Escena ---------- */
const bot = AIVOT.mount($('#bot'), { blink: true });
AIVOT.mount($('#toastBot'), { blink: false, expr: 'alert' });
const ctaBot = AIVOT.mount($('#ctaBot'), { blink: true, expr: 'happy' });
const rig = $('#rig');
const badge = $('#badge');
let drop = 0;
let swingAmp = 4;
let swingSpeed = 1;
let gazeTarget = { x: 540, y: 1300 };
function frame() {
  const t = performance.now() / 1000;
  const e = expr();
  bot.setExpr(e);
  const a = e === 'music' ? Math.sin(t * Math.PI * 1.66) * 6 : Math.sin(t * 1.7 * swingSpeed) * swingAmp + (e === 'alert' ? Math.sin(t * 24) * 3 : 0);
  rig.style.transform = `translateY(${drop}px) rotate(${a.toFixed(2)}deg)`;
  // los ojos miran al cursor (o al punto que digamos)
  const head = { x: SCREEN.x + 500, y: SCREEN.y + 150 + drop };
  bot.look(gazeTarget.x - head.x, gazeTarget.y - head.y);
  if (S.timer.mode !== 'idle') {
    badge.style.display = 'block';
    const s = Math.max(0, Math.ceil((S.timer.endsAt - Date.now()) / 1000));
    badge.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  } else badge.style.display = 'none';
  drawConfetti();
  requestAnimationFrame(frame);
}
setInterval(() => emit('tick', { timer: { ...S.timer }, expr: expr() }), 100);

/* Titulares */
async function title(l1, l2, small) {
  const head = $('#head');
  if ($('#h2').textContent) await tween(140, (k) => { head.style.opacity = 1 - k; });
  $('#h1').textContent = l1;
  $('#h2').textContent = l2;
  $('#h2').className = small ? 'small' : '';
  mark('pop');
  await tween(320, (k) => { head.style.opacity = Math.min(1, k * 2); head.style.transform = `scale(${0.82 + 0.18 * k})`; }, ease.back);
}
async function caption(text) {
  const c = $('#cap');
  if (!text) return tween(150, (k) => { c.style.opacity = 1 - k; });
  c.textContent = text;
  await tween(240, (k) => { c.style.opacity = k; c.style.transform = `translateX(-50%) translateY(${(1 - k) * 20}px)`; }, ease.out);
}

/* Cursor */
const cur = { x: 900, y: 1700 };
const curEl = $('#cursor');
function placeCursor() { curEl.style.transform = `translate(${cur.x - 8}px, ${cur.y - 4}px)`; gazeTarget = { ...cur }; }
async function moveTo(x, y, ms = 700) {
  const a = { ...cur };
  await tween(ms, (k) => { cur.x = a.x + (x - a.x) * k; cur.y = a.y + (y - a.y) * k + Math.sin(k * Math.PI) * -40; placeCursor(); });
}
async function click() {
  mark('click');
  const r = $('#ripple');
  r.style.left = cur.x + 'px';
  r.style.top = cur.y + 'px';
  await tween(320, (k) => { r.style.opacity = 1 - k; r.style.transform = `scale(${0.4 + k})`; }, ease.out);
}

/* Panel */
const wrap = $('#panelWrap');
const pdoc = () => $('#panel').contentDocument;
function panelPoint(sel) {
  const r = pdoc().querySelector(sel).getBoundingClientRect();
  return { x: SCREEN.x + PANEL.left + (r.left + r.width / 2) * PANEL.scale, y: SCREEN.y + PANEL.top + (r.top + r.height / 2) * PANEL.scale };
}
async function showPanel(on) {
  mark(on ? 'whoosh' : 'close');
  await tween(on ? 320 : 220, (k) => {
    const v = on ? k : 1 - k;
    wrap.style.opacity = v;
    wrap.style.transform = `translateY(${(1 - v) * -40}px) scale(${PANEL.scale * (0.92 + 0.08 * v)})`;
  }, on ? ease.back : ease.out);
}
async function clickIn(sel, ms = 600) {
  const p = panelPoint(sel);
  await moveTo(p.x, p.y, ms);
  await click();
  pdoc().querySelector(sel).click();
}
async function type(text, speed = 42) {
  const inp = pdoc().querySelector('#cmdIn');
  const p = panelPoint('#cmdIn');
  await moveTo(p.x - 120, p.y, 500);
  await click();
  inp.focus();
  for (const ch of text) {
    inp.value += ch;
    if (ch !== ' ') mark('key');
    await sleep(speed + (ch === ' ' ? 30 : 0));
  }
  await sleep(250);
  mark('send');
  pdoc().querySelector('#cmdForm').requestSubmit();
  inp.blur();
}

/* Archivos del escritorio */
const COLORS = { png: '#8B5CF6', jpg: '#8B5CF6', gif: '#8B5CF6', heic: '#8B5CF6', webp: '#8B5CF6', docx: '#2F6FE4', txt: '#64748B', md: '#64748B', xlsx: '#1E9E5A', pdf: '#E5484D', mp4: '#F97316', mov: '#F97316', mkv: '#F97316', mp3: '#EC4899', m4a: '#EC4899', zip: '#EAB308', rar: '#EAB308', '7z': '#EAB308', exe: '#0EA5E9', msi: '#0EA5E9', py: '#14B8A6', html: '#14B8A6', json: '#14B8A6' };
const fileEls = [];
function makeFiles() {
  const names = Object.values(GROUPS).flat().sort(() => 0.5 - Math.random());
  const box = $('#files');
  names.slice(0, 40).forEach((n, i) => {
    const ext = n.split('.').pop();
    const col = i % 8, row = Math.floor(i / 8);
    const x = 30 + col * 118 + (row % 2) * 10 + Math.random() * 14;
    const y = 420 + row * 150 + Math.random() * 16;
    const el = document.createElement('div');
    el.className = 'file';
    el.innerHTML = `<div class="ic" style="background:${COLORS[ext] || '#64748B'}">${ext.toUpperCase()}</div><div></div>`;
    el.lastChild.textContent = n.length > 14 ? n.slice(0, 12) + '…' : n;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.opacity = 0;
    el._p = { x, y };
    box.append(el);
    fileEls.push(el);
  });
}

/* Confeti */
const cv = $('#confetti').getContext('2d');
let bits = [];
function confetti(n = 140) {
  mark('tada');
  const cols = ['#5CE1FF', '#3DDC97', '#FFC83D', '#FF6FA5', '#ffffff', '#1C5FC4'];
  for (let i = 0; i < n; i++) bits.push({ x: 540 + (Math.random() - 0.5) * 260, y: 640, vx: (Math.random() - 0.5) * 24, vy: -Math.random() * 13 - 6, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, c: cols[i % cols.length], w: 10 + Math.random() * 10, h: 6 + Math.random() * 8 });
}
let lastC = 0;
function drawConfetti() {
  const now = performance.now();
  const dt = Math.min(2, (now - (lastC || now)) / 16.7);
  lastC = now;
  cv.clearRect(0, 0, 1080, 1920);
  bits = bits.filter((b) => b.y < 2000);
  for (const b of bits) {
    b.vy += 0.8 * dt; b.vx *= 0.99; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
    cv.save(); cv.translate(b.x, b.y); cv.rotate(b.r); cv.fillStyle = b.c; cv.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); cv.restore();
  }
}

/* ---------- Guion ---------- */
async function run() {
  await loadModule('util');
  await loadModule('parser');
  U = mods.util; P = mods.parser;
  seed();
  await new Promise((r) => { $('#panel').addEventListener('load', r, { once: true }); $('#panel').src = 'panel-frame.html'; });
  wrap.style.left = PANEL.left + 'px';
  wrap.style.top = PANEL.top + 'px';
  wrap.style.transform = `scale(${PANEL.scale})`;
  changed();
  makeFiles();
  drop = -520;
  placeCursor();
  curEl.style.opacity = 0;
  requestAnimationFrame(frame);
  window.__ready = true;
  await new Promise((r) => { window.__go = r; });
  T0 = performance.now();

  // 1 · Gancho: AIVOT baja colgando
  forced = 'happy';
  title('Este es', 'AIVOT');
  mark('drop');
  await tween(1100, (k) => { drop = -520 * (1 - k); }, ease.bounce);
  await sleep(700);
  forced = null;
  await sleep(900);

  // 2 · Sigue la mirada
  curEl.style.opacity = 1;
  title('Te sigue', 'con la mirada', true);
  await moveTo(180, 1200, 750);
  await moveTo(930, 900, 800);
  await moveTo(560, 1650, 700);

  // 3 · Música
  title('Pon música', 'y se anima', true);
  await moveTo(SCREEN.x + 500, SCREEN.y + 190, 600);
  await click();
  await showPanel(true);
  await type('pon lluvia', 50);
  mark('rain');
  await sleep(900);
  await clickIn('.tabs [data-tab="musica"]', 500);
  caption('O tus propias canciones 🎶');
  await sleep(2000);
  caption('');
  await clickIn('.tabs [data-tab="hoy"]', 450);

  // 4 · Foco
  title('Foco de', '40 minutos');
  await type('foco de 40 minutos');
  await sleep(1300);
  caption('Él cuida el tiempo');
  await sleep(1200);
  caption('');

  // 4 · Recordatorios en lenguaje natural
  title('Tú le escribes', 'él te recuerda', true);
  await type('recuérdame pagar la luz mañana a las 9', 34);
  await sleep(2300);

  // 5 · Hábitos
  title('8 vasos', 'de agua 💧', true);
  await type('tomé un vaso de agua', 40);
  await sleep(700);
  await clickIn('.habits li:first-child .plus', 500);
  await sleep(900);

  // 6 · Ordenar el escritorio
  await showPanel(false);
  title('40 archivos', 'sueltos', true);
  mark('pop');
  fileEls.forEach((el, i) => setTimeout(() => tween(260, (k) => { el.style.opacity = k; el.style.transform = `scale(${0.5 + 0.5 * k})`; }, ease.back), i * 22));
  await moveTo(700, 1500, 600);
  await sleep(1300);
  title('Un', 'clic');
  await moveTo(SCREEN.x + 500, SCREEN.y + 190, 600);
  await click();
  await showPanel(true);
  await type('ordena el escritorio', 38);
  await sleep(1200);
  await clickIn('#orgApply', 600);
  await showPanel(false);
  title('Y queda', 'ordenado', true);
  const folder = $('#folder');
  await tween(250, (k) => { folder.style.opacity = k; folder.style.transform = `scale(${0.6 + 0.4 * k})`; }, ease.back);
  mark('swoosh');
  await Promise.all(fileEls.map((el, i) => sleep(i * 28).then(() => tween(520, (k) => {
    const tx = 450 - el._p.x, ty = 1190 - el._p.y;
    el.style.transform = `translate(${tx * k}px, ${ty * k - Math.sin(k * Math.PI) * 160}px) scale(${1 - 0.7 * k})`;
    el.style.opacity = 1 - k * k;
  }, ease.inOut))));
  setFlash('celebrate', 2500);
  confetti(90);
  await tween(240, (k) => { folder.style.transform = `scale(${1 + 0.15 * Math.sin(k * Math.PI)})`; });
  await sleep(1000);

  // 6b · Iconos para carpetas
  title('Con iconos', 'nuevos 📁', true);
  await tween(200, (k) => { folder.style.opacity = 1 - k; });
  const grid = $('#igrid');
  ICONS.forEach((i) => { const d = document.createElement('div'); d.innerHTML = `<img src="../assets/folders/${i.id}.png" alt="">`; d.append(i.name); grid.append(d); });
  [...grid.children].forEach((d, n) => setTimeout(() => { if (n % 3 === 0) mark('pop'); tween(300, (k) => { d.style.opacity = k; d.style.transform = `scale(${0.4 + 0.6 * k})`; }, ease.back); }, n * 70));
  await moveTo(300, 1500, 600);
  await sleep(1700);
  caption('16 para elegir');
  await sleep(1500);
  caption('');
  await tween(250, (k) => { grid.style.opacity = 1 - k; });
  folder.style.opacity = 1;
  folder.style.transform = 'none';

  // 7 · Seguro
  title('Sin borrar', 'nada', true);
  await moveTo(SCREEN.x + 500, SCREEN.y + 190, 500);
  await click();
  await showPanel(true);
  await sleep(300);
  await clickIn('.tabs [data-tab="ordenar"]', 400);
  pdoc().querySelector('#orgHistory').scrollIntoView();
  caption('Y si te arrepientes: deshacer ↩');
  await moveTo(panelPoint('#orgHistory .btn').x, panelPoint('#orgHistory .btn').y, 700);
  await sleep(1500);
  caption('');
  await showPanel(false);
  await tween(250, (k) => { folder.style.opacity = 1 - k; });

  // 8 · Se duerme
  S.timer.mode = 'idle';
  musicOn = false;
  emit('player', { cmd: 'pause' });
  changed();
  title('Si no lo usas…', 'se duerme', true);
  await moveTo(1020, 1860, 600);
  forced = 'sleep';
  swingAmp = 1.5; swingSpeed = 0.5;
  await sleep(2300);

  // 9 · Avisos
  forced = 'alert';
  swingAmp = 4; swingSpeed = 1;
  title('Y nunca', 'se olvida', true);
  mark('ding');
  const toast = $('#toast');
  await tween(360, (k) => { toast.style.opacity = k; toast.style.transform = `translateX(${(1 - k) * 120}px)`; }, ease.back);
  await sleep(2100);
  await tween(200, (k) => { toast.style.opacity = 1 - k; });

  // 10 · Foco cumplido
  forced = 'focus';
  Object.assign(S.timer, { mode: 'focus', duration: 40 * 60000, endsAt: Date.now() + 2400, paused: false });
  title('Y cuando', 'terminas…', true);
  await sleep(2400);
  S.timer.mode = 'idle';
  forced = 'celebrate';
  title('¡Foco', 'cumplido!');
  confetti(160);
  await sleep(2300);

  // 11 · Cierre
  mark('outro');
  const cta = $('#cta');
  await tween(450, (k) => { cta.style.opacity = k; cta.querySelector('.logo').style.transform = `scale(${0.7 + 0.3 * k})`; }, ease.back);
  ctaBot.setExpr('happy');
  const free = cta.querySelector('.free');
  mark('pop');
  await tween(350, (k) => { free.style.transform = `scale(${0.5 + 0.5 * k})`; }, ease.back);
  await sleep(1200);
  ctaBot.setExpr('normal');
  await sleep(3000);
  window.__sfx = SFX;
  window.__done = true;
}
run();
