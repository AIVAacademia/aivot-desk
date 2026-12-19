'use strict';
// Prueba real de iconos de carpeta en el sistema donde corre (GitHub Actions: Windows, macOS y Linux).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { setIcon, removeIcon } = require('../../src/folder-icons');

const ASSETS = path.join(__dirname, '..', '..', 'assets', 'folders');
// En Linux hace falta gio con soporte de metadatos (escritorios GNOME, Cinnamon, MATE…)
const hasGio = () => {
  try {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'aivot-gio-'));
    execFileSync('gio', ['set', d, 'metadata::aivot-test', '1'], { stdio: 'ignore' });
    return true;
  } catch { return false; }
};

test('poner y quitar un icono de carpeta', { skip: process.platform === 'linux' && !hasGio() ? 'este Linux no guarda metadatos de carpeta (gio)' : false }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aivot-icono-'));
  fs.writeFileSync(path.join(dir, 'archivo.txt'), 'hola');
  await setIcon(dir, 'favoritos', ASSETS);

  if (process.platform === 'win32') {
    const ini = fs.readFileSync(path.join(dir, 'desktop.ini'), 'latin1');
    assert.match(ini, /IconResource=\.aivot-icon\.ico,0/);
    assert.ok(fs.existsSync(path.join(dir, '.aivot-icon.ico')));
    const attrs = execFileSync('attrib', [path.join(dir, 'desktop.ini')]).toString();
    assert.match(attrs, /^\s*A?\s*S\s*H|S\s+H/, 'desktop.ini oculto y de sistema: ' + attrs);
    const dattr = execFileSync('attrib', [dir]).toString();
    assert.match(dattr, /R/, 'carpeta marcada para leer desktop.ini: ' + dattr);
  } else if (process.platform === 'darwin') {
    assert.ok(fs.existsSync(path.join(dir, 'Icon\r')), 'macOS guarda el icono en «Icon\\r»');
  } else {
    const out = execFileSync('gio', ['info', '-a', 'metadata::custom-icon', dir]).toString();
    assert.match(out, /favoritos\.png/);
  }

  await removeIcon(dir);
  if (process.platform === 'win32') {
    assert.ok(!fs.existsSync(path.join(dir, 'desktop.ini')));
    assert.ok(!fs.existsSync(path.join(dir, '.aivot-icon.ico')));
  }
  if (process.platform === 'darwin') assert.ok(!fs.existsSync(path.join(dir, 'Icon\r')));
  assert.equal(fs.readFileSync(path.join(dir, 'archivo.txt'), 'utf8'), 'hola');
});

test('respeta un desktop.ini que ya existía (Windows)', { skip: process.platform !== 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aivot-icono-'));
  const original = '[.ShellClassInfo]\r\nLocalizedResourceName=Mi carpeta\r\n';
  fs.writeFileSync(path.join(dir, 'desktop.ini'), original, 'latin1');
  await setIcon(dir, 'trabajo', ASSETS);
  await removeIcon(dir);
  execFileSync('attrib', ['-h', '-s', path.join(dir, 'desktop.ini')]);
  assert.equal(fs.readFileSync(path.join(dir, 'desktop.ini'), 'latin1'), original);
});
