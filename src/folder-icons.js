'use strict';
/*
 * Iconos de carpeta de AIVOT: la lista (con su dibujo en SVG) y cómo aplicarlos
 * en Windows (desktop.ini), macOS (NSWorkspace vía osascript) y Linux (gio).
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const W = 'fill="#fff"';
const S = 'fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"';

// Dibujos en una caja de 100×100. «C» se reemplaza por el color de la carpeta.
const ICONS = [
  { id: 'aivot', name: 'AIVOT', color: '#1C5FC4', glyph: `<path d="M14 46 C14 10 86 10 86 46" ${S} stroke-width="7" stroke="#9FD4FF"/><rect x="18" y="22" width="64" height="52" rx="22" ${W}/><rect x="6" y="36" width="12" height="26" rx="5" fill="#9FD4FF"/><rect x="82" y="36" width="12" height="26" rx="5" fill="#9FD4FF"/><rect x="26" y="32" width="48" height="30" rx="12" fill="#0A1430"/><rect x="37" y="39" width="9" height="15" rx="4" fill="#5CE1FF"/><rect x="54" y="39" width="9" height="15" rx="4" fill="#5CE1FF"/>` },
  { id: 'imagenes', name: 'Imágenes', color: '#8B5CF6', glyph: `<rect x="10" y="18" width="80" height="64" rx="10" ${S} stroke-width="8"/><circle cx="35" cy="40" r="8" ${W}/><path d="M14 78 L40 52 L58 68 L70 57 L86 74 L86 78 Z" ${W}/>` },
  { id: 'documentos', name: 'Documentos', color: '#2F6FE4', glyph: `<path d="M24 6 H60 L82 28 V88 Q82 94 76 94 H24 Q18 94 18 88 V12 Q18 6 24 6 Z" ${W}/><path d="M60 6 V28 H82" fill="#D6E4FF"/><path d="M30 46 H70 M30 60 H70 M30 74 H56" stroke="C" stroke-width="6" stroke-linecap="round"/>` },
  { id: 'videos', name: 'Videos', color: '#F97316', glyph: `<rect x="8" y="20" width="84" height="60" rx="14" ${W}/><path d="M42 36 L66 50 L42 64 Z" fill="C"/>` },
  { id: 'audio', name: 'Audio', color: '#EC4899', glyph: `<path d="M40 72 V22 L82 12 V62" ${S} stroke-width="8"/><circle cx="28" cy="74" r="13" ${W}/><circle cx="70" cy="64" r="13" ${W}/>` },
  { id: 'comprimidos', name: 'Comprimidos', color: '#CA8A04', glyph: `<rect x="18" y="8" width="64" height="84" rx="10" ${W}/><path d="M44 8 h12 v8 h-12z M44 24 h12 v8 h-12z M44 40 h12 v8 h-12z" fill="C"/><rect x="40" y="56" width="20" height="22" rx="5" fill="C"/>` },
  { id: 'instaladores', name: 'Instaladores', color: '#0EA5E9', glyph: `<path d="M50 10 V58 M30 40 L50 60 L70 40" ${S} stroke-width="10"/><path d="M14 64 V84 H86 V64" ${S} stroke-width="10"/>` },
  { id: 'codigo', name: 'Código', color: '#0D9488', glyph: `<path d="M34 26 L12 50 L34 74 M66 26 L88 50 L66 74 M57 20 L43 80" ${S} stroke-width="9"/>` },
  { id: 'otros', name: 'Otros', color: '#64748B', glyph: `<circle cx="22" cy="50" r="10" ${W}/><circle cx="50" cy="50" r="10" ${W}/><circle cx="78" cy="50" r="10" ${W}/>` },
  { id: 'trabajo', name: 'Trabajo', color: '#475569', glyph: `<path d="M36 30 V22 Q36 16 42 16 H58 Q64 16 64 22 V30" ${S} stroke-width="8"/><rect x="8" y="30" width="84" height="56" rx="10" ${W}/><rect x="8" y="52" width="84" height="6" fill="C"/><rect x="44" y="48" width="12" height="14" rx="3" fill="C"/>` },
  { id: 'estudios', name: 'Estudios', color: '#4F46E5', glyph: `<path d="M50 16 L96 38 L50 60 L4 38 Z" ${W}/><path d="M24 48 V68 Q50 84 76 68 V48 L50 60 Z" ${W}/><path d="M88 42 V66" ${S} stroke-width="5"/><circle cx="88" cy="70" r="5" ${W}/>` },
  { id: 'proyectos', name: 'Proyectos', color: '#EAB308', glyph: `<path d="M50 8 A30 30 0 0 0 32 62 V72 H68 V62 A30 30 0 0 0 50 8 Z" ${W}/><rect x="36" y="78" width="28" height="8" rx="4" ${W}/><rect x="40" y="90" width="20" height="6" rx="3" ${W}/><path d="M42 40 L50 52 L58 40" fill="none" stroke="C" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: 'juegos', name: 'Juegos', color: '#16A34A', glyph: `<path d="M26 30 H74 C88 30 94 42 96 58 L97 70 C98 82 86 86 78 78 L68 68 H32 L22 78 C14 86 2 82 3 70 L4 58 C6 42 12 30 26 30 Z" ${W}/><path d="M18 48 H38 M28 38 V58" stroke="C" stroke-width="7" stroke-linecap="round"/><circle cx="68" cy="44" r="5.5" fill="C"/><circle cx="80" cy="54" r="5.5" fill="C"/>` },
  { id: 'favoritos', name: 'Favoritos', color: '#F59E0B', glyph: `<path d="M50 6 L62 36 L94 38 L69 58 L77 90 L50 72 L23 90 L31 58 L6 38 L38 36 Z" ${W} stroke="#fff" stroke-width="4" stroke-linejoin="round"/>` },
  { id: 'finanzas', name: 'Finanzas', color: '#059669', glyph: `<circle cx="50" cy="50" r="42" ${W}/><path d="M62 34 Q58 26 48 27 Q36 28 37 38 Q38 46 50 49 Q63 52 63 61 Q62 72 49 72 Q38 72 35 63 M50 18 V82" fill="none" stroke="C" stroke-width="7" stroke-linecap="round"/>` },
  { id: 'personal', name: 'Personal', color: '#E11D48', glyph: `<path d="M50 88 C20 66 6 50 8 32 C10 16 26 8 38 12 C44 14 48 18 50 24 C52 18 56 14 62 12 C74 8 90 16 92 32 C94 50 80 66 50 88 Z" ${W}/>` },
];
const BY_ID = Object.fromEntries(ICONS.map((i) => [i.id, i]));

// Las carpetas que crea el organizador
const CATEGORY_ICON = {
  Imágenes: 'imagenes', Documentos: 'documentos', Videos: 'videos', Audio: 'audio',
  Comprimidos: 'comprimidos', Instaladores: 'instaladores', Código: 'codigo', Otros: 'otros',
};

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c * k)));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('');
}

/** Dibujo completo de la carpeta (SVG 256×256). */
function folderSVG(icon) {
  const c = icon.color;
  const glyph = icon.glyph.replace(/="C"/g, `="${c}"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
<defs>
  <linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(c, 1.18)}"/><stop offset="1" stop-color="${c}"/></linearGradient>
  <filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#000" flood-opacity=".28"/></filter>
</defs>
<path d="M20 60 Q20 40 40 40 H96 Q106 40 113 48 L126 62 H216 Q236 62 236 82 V200 Q236 220 216 220 H40 Q20 220 20 200 Z" fill="${shade(c, 0.72)}"/>
<rect x="20" y="84" width="216" height="140" rx="20" fill="url(#f)" filter="url(#s)"/>
<rect x="34" y="92" width="188" height="4" rx="2" fill="#fff" opacity=".25"/>
<g transform="translate(83 109) scale(0.9)" filter="url(#s)">${glyph}</g>
</svg>`;
}

/** Empaqueta varias imágenes PNG en un .ico (formato con PNG dentro, Windows Vista o más nuevo). */
function packIco(pngs) {
  // pngs: [{ size, data: Buffer }]
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const dir = Buffer.alloc(16 * pngs.length);
  let offset = 6 + dir.length;
  pngs.forEach((p, i) => {
    const o = i * 16;
    dir.writeUInt8(p.size >= 256 ? 0 : p.size, o);
    dir.writeUInt8(p.size >= 256 ? 0 : p.size, o + 1);
    dir.writeUInt8(0, o + 2);
    dir.writeUInt8(0, o + 3);
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(p.data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += p.data.length;
  });
  return Buffer.concat([header, dir, ...pngs.map((p) => p.data)]);
}

/* ---------- Aplicar y quitar iconos ---------- */

// Archivos que deja un icono dentro de la carpeta (no cuentan como contenido)
const ICON_FILES = new Set(['desktop.ini', '.aivot-icon.ico', '.aivot-desktop.ini.bak', 'Icon\r']);

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true, timeout: 15000 }, (err, stdout, stderr) => {
      if (err) reject(new Error((stderr || err.message).toString().trim().split('\n').pop()));
      else resolve(stdout);
    });
  });
}

async function setIcon(dir, id, assetsDir, platform = process.platform) {
  const icon = BY_ID[id];
  if (!icon) throw new Error('Icono desconocido');
  if (!fs.statSync(dir).isDirectory()) throw new Error('No es una carpeta');
  if (platform === 'win32') {
    const ini = path.join(dir, 'desktop.ini');
    const bak = path.join(dir, '.aivot-desktop.ini.bak');
    const ico = path.join(dir, '.aivot-icon.ico');
    await run('attrib', ['-h', '-s', '-r', ini]).catch(() => {});
    await run('attrib', ['-h', '-s', '-r', ico]).catch(() => {});
    // Si la carpeta ya tenía su desktop.ini (y no es nuestro), lo guardamos para poder restaurarlo
    if (fs.existsSync(ini) && !fs.existsSync(bak) && !fs.readFileSync(ini, 'latin1').includes('.aivot-icon.ico')) {
      fs.copyFileSync(ini, bak);
      await run('attrib', ['+h', bak]).catch(() => {});
    }
    fs.copyFileSync(path.join(assetsDir, `${id}.ico`), ico);
    fs.writeFileSync(ini, '[.ShellClassInfo]\r\nIconResource=.aivot-icon.ico,0\r\n[ViewState]\r\nMode=\r\nVid=\r\nFolderType=Generic\r\n', 'latin1');
    await run('attrib', ['+h', '+s', ini]);
    await run('attrib', ['+h', ico]).catch(() => {});
    await run('attrib', ['+r', dir]); // así el Explorador lee el desktop.ini
    return;
  }
  const png = path.join(assetsDir, `${id}.png`);
  if (platform === 'darwin') {
    const script = 'function run(a){ObjC.import("AppKit");var img=$.NSImage.alloc.initWithContentsOfFile(a[0]);'
      + 'if(!$.NSWorkspace.sharedWorkspace.setIconForFileOptions(img,a[1],0)){throw new Error("macOS no permitió cambiar el icono");}}';
    await run('osascript', ['-l', 'JavaScript', '-e', script, png, dir]);
    return;
  }
  await run('gio', ['set', dir, 'metadata::custom-icon', 'file://' + png]).catch(() => {
    throw new Error('tu escritorio de Linux no permite iconos personalizados en carpetas');
  });
}

async function removeIcon(dir, platform = process.platform) {
  if (platform === 'win32') {
    const ini = path.join(dir, 'desktop.ini');
    const bak = path.join(dir, '.aivot-desktop.ini.bak');
    const ico = path.join(dir, '.aivot-icon.ico');
    await run('attrib', ['-h', '-s', '-r', ini]).catch(() => {});
    await run('attrib', ['-h', '-s', '-r', ico]).catch(() => {});
    if (fs.existsSync(ico)) fs.unlinkSync(ico);
    if (fs.existsSync(bak)) {
      await run('attrib', ['-h', bak]).catch(() => {});
      fs.renameSync(bak, ini);
      await run('attrib', ['+h', '+s', ini]).catch(() => {});
    } else if (fs.existsSync(ini) && fs.readFileSync(ini, 'latin1').includes('.aivot-icon.ico')) {
      fs.unlinkSync(ini);
      await run('attrib', ['-r', dir]).catch(() => {});
    }
    return;
  }
  if (platform === 'darwin') {
    const script = 'function run(a){ObjC.import("AppKit");$.NSWorkspace.sharedWorkspace.setIconForFileOptions(null,a[0],0);}';
    await run('osascript', ['-l', 'JavaScript', '-e', script, dir]);
    return;
  }
  await run('gio', ['set', '-t', 'unset', dir, 'metadata::custom-icon']);
}

module.exports = { ICONS, BY_ID, CATEGORY_ICON, ICON_FILES, folderSVG, packIco, setIcon, removeIcon };
