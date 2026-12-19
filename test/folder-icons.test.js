'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { ICONS, CATEGORY_ICON, packIco, folderSVG } = require('../src/folder-icons');

test('cada icono tiene su PNG y su ICO válido', () => {
  for (const i of ICONS) {
    const png = path.join(__dirname, '..', 'assets', 'folders', `${i.id}.png`);
    const ico = fs.readFileSync(path.join(__dirname, '..', 'assets', 'folders', `${i.id}.ico`));
    assert.ok(fs.existsSync(png), i.id);
    assert.equal(ico.readUInt16LE(2), 1, 'tipo icono');
    assert.equal(ico.readUInt16LE(4), 7, 'siete tamaños');
    assert.ok(folderSVG(i).startsWith('<svg'));
  }
});

test('todas las categorías del organizador tienen icono', () => {
  const { categoryOf } = require('../src/organizer');
  for (const f of ['a.jpg', 'a.pdf', 'a.mp4', 'a.mp3', 'a.zip', 'a.exe', 'a.py', 'a.xyz']) {
    assert.ok(ICONS.some((i) => i.id === CATEGORY_ICON[categoryOf(f)]), f);
  }
});

test('packIco arma la cabecera', () => {
  const b = packIco([{ size: 16, data: Buffer.from('abc') }, { size: 256, data: Buffer.from('defg') }]);
  assert.equal(b.readUInt16LE(4), 2);
  assert.equal(b.readUInt8(6 + 16), 0); // 256 se guarda como 0
  assert.equal(b.readUInt32LE(6 + 12), 6 + 32);
  assert.equal(b.length, 6 + 32 + 7);
});
