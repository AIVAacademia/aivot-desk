const test = require('node:test');
const assert = require('node:assert');
const { score, findApp, resolve, parseDesktop } = require('../src/apps');

const INDEX = [
  { name: 'Spotify', appId: 'SpotifyAB.SpotifyMusic' },
  { name: 'Word', appId: 'Microsoft.Office.WINWORD.EXE.15' },
  { name: 'Excel', appId: 'Microsoft.Office.EXCEL.EXE.15' },
  { name: 'Google Chrome', appId: 'Chrome' },
  { name: 'Calculadora', appId: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App' },
  { name: 'WhatsApp', appId: '5319275A.WhatsAppDesktop' },
  { name: 'Visual Studio Code', path: '/x/code.desktop', id: 'code.desktop' },
  { name: 'Zoom Workplace', appId: 'zoom' },
];

test('coincidencias de nombres', () => {
  assert.strictEqual(score('spotify', 'Spotify'), 100);
  assert.ok(score('chrome', 'Google Chrome') >= 90);
  assert.ok(score('zoom', 'Zoom Workplace') >= 80);
  assert.strictEqual(score('word', 'WordPad Lite Password'), 0);
  assert.strictEqual(findApp('Google Chrome', INDEX).name, 'Google Chrome');
  assert.strictEqual(findApp('navegador', INDEX).name, 'Google Chrome');
  assert.strictEqual(findApp('vscode', INDEX).name, 'Visual Studio Code');
  assert.strictEqual(findApp('photoshop', INDEX), null);
});

test('qué abrir: app, carpeta, página o nada', () => {
  assert.strictEqual(resolve('spotify', INDEX).kind, 'app');
  assert.strictEqual(resolve('whatsapp', INDEX).kind, 'app'); // instalada gana a la web
  assert.deepStrictEqual(resolve('whatsapp', []), { kind: 'site', url: 'https://web.whatsapp.com', name: 'whatsapp' });
  assert.strictEqual(resolve('carpeta descargas', INDEX).key, 'downloads');
  assert.strictEqual(resolve('mis documentos'.replace('mis ', ''), INDEX).key, 'documents');
  assert.strictEqual(resolve('YouTube', INDEX).url, 'https://www.youtube.com');
  assert.strictEqual(resolve('aivaacademia.com', INDEX).url, 'https://aivaacademia.com');
  assert.strictEqual(resolve('calculadora', [], 'win32').exe, 'calc.exe');
  assert.strictEqual(resolve('calculadora', [], 'linux'), null);
  assert.strictEqual(resolve('rm -rf /', INDEX), null);
});

test('lee archivos .desktop de Linux', () => {
  assert.deepStrictEqual(parseDesktop('[Desktop Entry]\nType=Application\nName=Calculator\nName[es]=Calculadora\nGenericName=Calc\nExec=x'), { name: 'Calculadora', generic: 'Calc' });
  assert.strictEqual(parseDesktop('[Desktop Entry]\nName=Oculta\nNoDisplay=true'), null);
  assert.strictEqual(parseDesktop('[Desktop Entry]\nType=Link\nName=Web'), null);
  assert.strictEqual(parseDesktop('[Desktop Entry]\nName=App\n[Desktop Action new]\nName=Nueva ventana').name, 'App');
});
