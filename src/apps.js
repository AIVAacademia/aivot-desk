/* Abrir aplicaciones, páginas web y carpetas por su nombre: «abre spotify y word».
   Solo abre lo que encuentra en la lista de apps instaladas del sistema, en una lista fija
   de páginas conocidas o en las carpetas del usuario. El texto nunca se ejecuta como comando. */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile, spawn } = require('child_process');
const { norm } = require('./util');

const clean = (s) => norm(String(s || '')).replace(/[®™©]/g, '').replace(/[^a-z0-9+#.\s-]/g, ' ').replace(/\s+/g, ' ').trim();

// Nombres en español → cómo se suelen llamar las apps en cada sistema
const ALIASES = {
  calculadora: ['calculadora', 'calculator', 'gnome calculator', 'kcalc'],
  'bloc de notas': ['bloc de notas', 'notepad', 'textedit', 'editor de texto', 'text editor', 'gedit'],
  notas: ['notas', 'notes', 'sticky notes', 'notas rapidas', 'bloc de notas', 'notepad'],
  navegador: ['google chrome', 'microsoft edge', 'firefox', 'safari', 'brave', 'opera'],
  internet: ['google chrome', 'microsoft edge', 'firefox', 'safari', 'brave', 'opera'],
  chrome: ['google chrome', 'chrome'],
  edge: ['microsoft edge'],
  explorador: ['explorador de archivos', 'file explorer', 'finder', 'archivos', 'files', 'nautilus', 'dolphin'],
  'explorador de archivos': ['explorador de archivos', 'file explorer', 'finder', 'archivos', 'files'],
  archivos: ['explorador de archivos', 'file explorer', 'finder', 'archivos', 'files'],
  configuracion: ['configuracion', 'settings', 'ajustes del sistema', 'system settings', 'preferencias del sistema', 'system preferences'],
  ajustes: ['configuracion', 'settings', 'ajustes del sistema', 'system settings', 'preferencias del sistema'],
  word: ['word', 'microsoft word', 'libreoffice writer', 'pages'],
  excel: ['excel', 'microsoft excel', 'libreoffice calc', 'numbers'],
  powerpoint: ['powerpoint', 'microsoft powerpoint', 'libreoffice impress', 'keynote'],
  terminal: ['terminal', 'windows terminal', 'simbolo del sistema', 'command prompt', 'gnome terminal', 'konsole'],
  consola: ['terminal', 'windows terminal', 'simbolo del sistema', 'command prompt'],
  camara: ['camara', 'camera', 'photo booth', 'cheese'],
  fotos: ['fotos', 'photos', 'shotwell'],
  correo: ['outlook', 'correo', 'mail', 'thunderbird'],
  calendario: ['calendario', 'calendar'],
  paint: ['paint', 'mspaint'],
  teams: ['microsoft teams', 'teams'],
  'visual studio code': ['visual studio code', 'code'],
  vscode: ['visual studio code', 'code'],
};

// Carpetas del usuario (claves de app.getPath)
const FOLDERS = { escritorio: 'desktop', descargas: 'downloads', documentos: 'documents', imagenes: 'pictures', fotos: 'pictures', musica: 'music', videos: 'videos', 'carpeta personal': 'home', inicio: 'home' };

// Páginas conocidas, si no hay una app instalada con ese nombre
const SITES = {
  youtube: 'https://www.youtube.com', gmail: 'https://mail.google.com', google: 'https://www.google.com',
  whatsapp: 'https://web.whatsapp.com', 'whatsapp web': 'https://web.whatsapp.com', facebook: 'https://www.facebook.com',
  instagram: 'https://www.instagram.com', tiktok: 'https://www.tiktok.com', netflix: 'https://www.netflix.com',
  chatgpt: 'https://chatgpt.com', claude: 'https://claude.ai', canva: 'https://www.canva.com', drive: 'https://drive.google.com',
  'google drive': 'https://drive.google.com', classroom: 'https://classroom.google.com', 'google classroom': 'https://classroom.google.com',
  meet: 'https://meet.google.com', 'google meet': 'https://meet.google.com', maps: 'https://maps.google.com', 'google maps': 'https://maps.google.com',
  traductor: 'https://translate.google.com', 'google traductor': 'https://translate.google.com', calendario: 'https://calendar.google.com',
  'google calendar': 'https://calendar.google.com', spotify: 'https://open.spotify.com', outlook: 'https://outlook.live.com',
  'aiva academia': 'https://aivaacademia.com', aiva: 'https://aivaacademia.com', linkedin: 'https://www.linkedin.com',
  x: 'https://x.com', twitter: 'https://x.com', amazon: 'https://www.amazon.com', 'mercado libre': 'https://www.mercadolibre.com',
  github: 'https://github.com', wikipedia: 'https://es.wikipedia.org', zoom: 'https://zoom.us', twitch: 'https://www.twitch.tv',
};

// Apps de Windows que siempre están, por si la lista del sistema no las trae
const WIN_BUILTIN = {
  calculadora: { exe: 'calc.exe', name: 'Calculadora' },
  'bloc de notas': { exe: 'notepad.exe', name: 'Bloc de notas' },
  paint: { exe: 'mspaint.exe', name: 'Paint' },
  explorador: { exe: 'explorer.exe', name: 'Explorador de archivos' },
  'explorador de archivos': { exe: 'explorer.exe', name: 'Explorador de archivos' },
  archivos: { exe: 'explorer.exe', name: 'Explorador de archivos' },
  configuracion: { url: 'ms-settings:', name: 'Configuración' },
  ajustes: { url: 'ms-settings:', name: 'Configuración' },
  terminal: { exe: 'cmd.exe', name: 'Símbolo del sistema' },
  consola: { exe: 'cmd.exe', name: 'Símbolo del sistema' },
};

const SKIP = /\b(desinstal|uninstall|readme|leeme|lease|ayuda|help|manual|release notes|documentation|documentacion|license|licencia|website|sitio web)/;

/** Qué tan bien coincide una búsqueda con el nombre de una app (0 = nada). */
function score(q, name) {
  const a = clean(q), b = clean(name);
  if (!a || !b) return 0;
  if (a === b) return 100;
  const strip = (s) => s.replace(/^(microsoft|google|adobe|apple|mozilla) /, '');
  if (strip(b) === a || strip(a) === b) return 95;
  const words = b.split(' ');
  const qw = a.split(' ');
  if (b.startsWith(a + ' ')) return 88 - Math.min(10, words.length - qw.length);
  if (qw.every((w) => words.includes(w))) return 80 - Math.min(15, words.length - qw.length);
  if (a.length >= 5 && words.some((w) => w.startsWith(a))) return 60;
  return 0;
}

/** La mejor app de la lista para lo que pidió la persona. */
function findApp(query, index) {
  const q = clean(query);
  const terms = ALIASES[q] || [q];
  let best = null;
  terms.forEach((term, i) => {
    for (const app of index) {
      const s = score(term, app.name) - i * 2;
      if (s >= 60 && (!best || s > best.s || (s === best.s && app.name.length < best.app.name.length))) best = { s, app };
    }
  });
  return best && best.app;
}

/** Decide qué abrir: carpeta, app instalada, app de Windows, página conocida o dirección web. */
function resolve(query, index, platform = process.platform) {
  const q = clean(query).replace(/^(?:la |el )?carpeta (?:de )?(?:mis |mi |las |los )?/, '');
  if (FOLDERS[q]) return { kind: 'folder', key: FOLDERS[q], name: query };
  const app = findApp(q, index);
  if (app) return { kind: 'app', app, name: app.name };
  if (platform === 'win32' && WIN_BUILTIN[q]) return { kind: 'builtin', ...WIN_BUILTIN[q] };
  if (SITES[q]) return { kind: 'site', url: SITES[q], name: query };
  const raw = String(query).trim();
  if (/^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?$/i.test(raw)) {
    return { kind: 'site', url: /^https?:\/\//i.test(raw) ? raw : 'https://' + raw, name: raw };
  }
  return null;
}

/* ---------- Lista de apps instaladas ---------- */

function run(cmd, args, timeout = 20000) {
  return new Promise((res) => execFile(cmd, args, { windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024 }, (err, out) => res(err ? null : out)));
}

function walk(dir, depth, test, out = []) {
  let list;
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    const p = path.join(dir, e.name);
    if (test(e, p)) out.push(p);
    else if (e.isDirectory() && depth > 0 && !e.name.endsWith('.app')) walk(p, depth - 1, test, out);
  }
  return out;
}

/** Lee un archivo .desktop de Linux: nombre (en español si hay) y si se muestra. */
function parseDesktop(text) {
  const main = text.split(/^\[(?!Desktop Entry\])/m)[0];
  const get = (k) => { const m = new RegExp(`^${k.replace(/[[\]]/g, '\\$&')}=(.*)$`, 'm').exec(main); return m ? m[1].trim() : null; };
  if ((get('Type') || 'Application') !== 'Application') return null;
  if (/^true$/i.test(get('NoDisplay') || '') || /^true$/i.test(get('Hidden') || '')) return null;
  const name = get('Name[es]') || get('Name');
  return name ? { name, generic: get('GenericName[es]') || get('GenericName') } : null;
}

async function listWindows() {
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
    '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress']);
  let apps = [];
  if (out) {
    try { apps = [].concat(JSON.parse(out)).filter((a) => a && a.Name && a.AppID).map((a) => ({ name: a.Name, appId: a.AppID })); } catch { apps = []; }
  }
  if (apps.length) return apps;
  // Respaldo: accesos directos del menú Inicio
  const dirs = [path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
  return dirs.flatMap((d) => walk(d, 3, (e) => e.isFile() && /\.(lnk|url)$/i.test(e.name)))
    .map((p) => ({ name: path.basename(p).replace(/\.(lnk|url)$/i, ''), path: p }));
}

function listMac() {
  const dirs = ['/Applications', '/System/Applications', '/System/Applications/Utilities', '/Applications/Utilities', path.join(os.homedir(), 'Applications')];
  return dirs.flatMap((d) => walk(d, 1, (e) => e.name.endsWith('.app')))
    .map((p) => ({ name: path.basename(p, '.app'), path: p }));
}

function listLinux() {
  const home = os.homedir();
  const dirs = [path.join(home, '.local/share/applications'), '/usr/share/applications', '/usr/local/share/applications',
    '/var/lib/flatpak/exports/share/applications', path.join(home, '.local/share/flatpak/exports/share/applications'), '/var/lib/snapd/desktop/applications'];
  const seen = new Set();
  const apps = [];
  for (const p of dirs.flatMap((d) => walk(d, 1, (e) => e.name.endsWith('.desktop')))) {
    const id = path.basename(p);
    if (seen.has(id)) continue;
    seen.add(id);
    let info;
    try { info = parseDesktop(fs.readFileSync(p, 'utf8')); } catch { info = null; }
    if (!info) continue;
    apps.push({ name: info.name, path: p, id });
    if (info.generic && info.generic !== info.name) apps.push({ name: info.generic, path: p, id, generic: true });
  }
  return apps;
}

let cache = null;
let cacheAt = 0;
async function listApps(force = false) {
  if (cache && !force && Date.now() - cacheAt < 10 * 60000) return cache;
  let apps = [];
  try {
    if (process.platform === 'win32') apps = await listWindows();
    else if (process.platform === 'darwin') apps = listMac();
    else apps = listLinux();
  } catch { apps = []; }
  cache = apps.filter((a) => !SKIP.test(clean(a.name)));
  cacheAt = Date.now();
  return cache;
}

/* ---------- Abrir ---------- */

function detached(cmd, args) {
  return new Promise((res) => {
    let done = false;
    const finish = (ok) => { if (!done) { done = true; res(ok); } };
    try {
      const p = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: false });
      p.once('error', () => finish(false));
      p.once('exit', (code) => finish(code === 0 || code === null || process.platform === 'win32'));
      p.unref();
      setTimeout(() => finish(true), 1500);
    } catch { finish(false); }
  });
}

/** Abre lo que resolve() decidió. shell es el de Electron; getPath, app.getPath. */
async function launch(target, { shell, getPath }) {
  switch (target.kind) {
    case 'folder': return !(await shell.openPath(getPath(target.key)));
    case 'site': await shell.openExternal(target.url); return true;
    case 'builtin':
      if (target.url) { await shell.openExternal(target.url); return true; }
      return detached(target.exe, []);
    case 'app': {
      const a = target.app;
      if (a.appId) return detached('explorer.exe', ['shell:AppsFolder\\' + a.appId]);
      if (process.platform === 'linux') {
        if (await detached('gtk-launch', [a.id.replace(/\.desktop$/, '')])) return true;
        return detached('gio', ['launch', a.path]);
      }
      return !(await shell.openPath(a.path));
    }
    default: return false;
  }
}

/** Abre varias cosas por su nombre. Devuelve lo que abrió y lo que no encontró. */
async function openByName(names, deps) {
  let index = await listApps();
  const opened = [];
  const missing = [];
  let refreshed = false;
  for (const n of names) {
    let t = resolve(n, index);
    if ((!t || t.kind === 'site') && !refreshed) {
      // quizá se instaló hace poco: refrescamos la lista una vez
      refreshed = true;
      index = await listApps(true);
      t = resolve(n, index) || t;
    }
    if (t && (await launch(t, deps))) opened.push(t);
    else missing.push(n);
  }
  return { opened, missing };
}

module.exports = { score, findApp, resolve, parseDesktop, listApps, openByName, clean };
