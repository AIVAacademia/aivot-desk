'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const org = require('../src/organizer');

test('ordena, no toca accesos directos y deshace todo', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aivot-'));
  const files = ['foto.JPG', 'informe.pdf', 'clase.mp4', 'tema.mp3', 'raro.xyz', 'Chrome.lnk', '.oculto', 'desktop.ini'];
  for (const f of files) fs.writeFileSync(path.join(dir, f), f);
  fs.mkdirSync(path.join(dir, 'Mi carpeta'));

  const p = org.plan(dir);
  assert.equal(p.total, 5);
  assert.deepEqual(Object.keys(p.groups).sort(), ['Audio', 'Documentos', 'Imágenes', 'Otros', 'Videos']);

  const rec = org.apply(dir);
  assert.equal(rec.moved, 5);
  assert.ok(fs.existsSync(path.join(dir, org.TARGET, 'Imágenes', 'foto.JPG')));
  assert.ok(fs.existsSync(path.join(dir, 'Chrome.lnk')));
  assert.ok(fs.existsSync(path.join(dir, 'Mi carpeta')));

  // Un archivo nuevo con el mismo nombre no pisa al anterior
  fs.writeFileSync(path.join(dir, 'informe.pdf'), 'v2');
  const rec2 = org.apply(dir);
  assert.ok(fs.existsSync(path.join(dir, org.TARGET, 'Documentos', 'informe (2).pdf')));

  // Las carpetas creadas pueden tener icono: no deben impedir que deshacer las limpie
  fs.writeFileSync(path.join(dir, org.TARGET, 'Audio', 'desktop.ini'), '[.ShellClassInfo]');
  fs.writeFileSync(path.join(dir, org.TARGET, 'Audio', '.aivot-icon.ico'), 'ico');
  if (process.platform === 'darwin' || process.platform === 'linux') fs.writeFileSync(path.join(dir, org.TARGET, 'Videos', 'Icon\r'), '');
  else fs.writeFileSync(path.join(dir, org.TARGET, 'Videos', 'desktop.ini'), '[.ShellClassInfo]');

  org.undo(rec2);
  const u = org.undo(rec);
  // informe.pdf v2 volvió a su sitio, así que el original se queda a salvo en la carpeta ordenada
  assert.equal(u.restored, 4);
  assert.equal(u.errors.length, 1);
  assert.ok(fs.existsSync(path.join(dir, org.TARGET, 'Documentos', 'informe.pdf')));
  for (const f of files) assert.ok(fs.existsSync(path.join(dir, f)), f);
  assert.ok(!fs.existsSync(path.join(dir, org.TARGET, 'Audio')), 'carpeta Audio con icono limpiada');
  assert.ok(!fs.existsSync(path.join(dir, org.TARGET, 'Videos')), 'carpeta Videos con icono limpiada');
  fs.rmSync(dir, { recursive: true });
});
