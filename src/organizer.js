'use strict';
/*
 * Ordena archivos sueltos de una carpeta por tipo.
 * Nunca borra nada: solo mueve a «Ordenado por AIVOT/<Categoría>» y guarda
 * la lista de movimientos para poder deshacer.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ICON_FILES } = require('./folder-icons');

const TARGET = 'Ordenado por AIVOT';

const CATEGORIES = {
  Imágenes: 'jpg jpeg png gif webp bmp svg heic heif tif tiff ico psd ai raw cr2 nef avif',
  Documentos: 'pdf doc docx odt rtf txt md xls xlsx xlsm ods csv ppt pptx odp pages numbers key epub',
  Videos: 'mp4 mov avi mkv webm wmv flv m4v 3gp',
  Audio: 'mp3 wav ogg flac m4a aac wma opus mid midi',
  Comprimidos: 'zip rar 7z tar gz tgz bz2 xz iso dmg',
  Instaladores: 'exe msi pkg deb rpm appimage apk',
  Código: 'js ts jsx tsx py html htm css json java c cpp h cs php rb go rs sh bat ps1 ipynb sql xml yml yaml',
};
const EXT_TO_CAT = {};
for (const [cat, list] of Object.entries(CATEGORIES)) for (const e of list.split(' ')) EXT_TO_CAT[e] = cat;

// Accesos directos y archivos del sistema: se quedan donde están.
const SKIP_EXT = new Set(['lnk', 'url', 'desktop', 'webloc', 'ini', 'alias']);
const SKIP_NAMES = new Set(['desktop.ini', 'thumbs.db', '.ds_store', '.localized']);

function categoryOf(name) {
  const ext = path.extname(name).slice(1).toLowerCase();
  return EXT_TO_CAT[ext] || 'Otros';
}

function shouldSkip(name) {
  const lower = name.toLowerCase();
  if (lower.startsWith('.') || lower.startsWith('~$')) return true;
  if (SKIP_NAMES.has(lower)) return true;
  return SKIP_EXT.has(path.extname(lower).slice(1));
}

function freeName(dir, name, taken) {
  const ext = path.extname(name);
  const base = name.slice(0, name.length - ext.length);
  let candidate = name;
  let i = 2;
  while (taken.has(path.join(dir, candidate).toLowerCase()) || fs.existsSync(path.join(dir, candidate))) {
    candidate = `${base} (${i++})${ext}`;
  }
  taken.add(path.join(dir, candidate).toLowerCase());
  return candidate;
}

/** Calcula qué se movería, sin tocar nada. */
function plan(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const groups = {};
  const moves = [];
  const taken = new Set();
  for (const e of entries) {
    if (!e.isFile() || shouldSkip(e.name)) continue;
    const cat = categoryOf(e.name);
    const destDir = path.join(dir, TARGET, cat);
    const to = path.join(destDir, freeName(destDir, e.name, taken));
    (groups[cat] ||= []).push(e.name);
    moves.push({ from: path.join(dir, e.name), to, cat });
  }
  return { dir, total: moves.length, groups, moves, target: path.join(dir, TARGET) };
}

/** Mueve los archivos. Devuelve el registro para deshacer. */
function apply(dir) {
  const p = plan(dir);
  const done = [];
  const errors = [];
  for (const mv of p.moves) {
    try {
      fs.mkdirSync(path.dirname(mv.to), { recursive: true });
      if (fs.existsSync(mv.to)) throw new Error('ya existe');
      fs.renameSync(mv.from, mv.to);
      done.push({ from: mv.from, to: mv.to });
    } catch (err) {
      errors.push({ file: path.basename(mv.from), error: err.code === 'EBUSY' || err.code === 'EPERM' ? 'está en uso' : err.message });
    }
  }
  return { dir, moved: done.length, errors, moves: done, at: Date.now() };
}

/** Devuelve los archivos a su lugar. Solo borra carpetas de AIVOT que quedaron vacías. */
function undo(record) {
  let restored = 0;
  const errors = [];
  for (const mv of [...record.moves].reverse()) {
    try {
      if (!fs.existsSync(mv.to)) throw new Error('ya no está en la carpeta ordenada');
      if (fs.existsSync(mv.from)) throw new Error('ya hay un archivo con ese nombre');
      fs.renameSync(mv.to, mv.from);
      restored++;
    } catch (err) {
      errors.push({ file: path.basename(mv.from), error: err.message });
    }
  }
  const root = path.join(record.dir, TARGET);
  try {
    for (const cat of fs.readdirSync(root)) {
      const d = path.join(root, cat);
      if (fs.statSync(d).isDirectory()) removeIfEmpty(d);
    }
    removeIfEmpty(root);
  } catch { /* nada que limpiar */ }
  return { restored, errors };
}

/** Borra una carpeta de AIVOT si quedó vacía (sin contar los archivos de su icono). */
function removeIfEmpty(d) {
  const rest = fs.readdirSync(d).filter((n) => !ICON_FILES.has(n));
  if (rest.length) return false;
  if (process.platform === 'win32') {
    try { execFileSync('attrib', ['-r', '-h', '-s', d + '\\*', '/S'], { windowsHide: true }); } catch { /* sin atributos */ }
    try { execFileSync('attrib', ['-r', d], { windowsHide: true }); } catch { /* sin atributos */ }
  }
  for (const n of fs.readdirSync(d)) fs.unlinkSync(path.join(d, n));
  fs.rmdirSync(d);
  return true;
}

module.exports = { plan, apply, undo, categoryOf, TARGET };
