// Lee de verdad la lista de apps instaladas del sistema (no abre ninguna).
const test = require('node:test');
const assert = require('node:assert');
const { listApps, findApp } = require('../../src/apps');

test('encuentra las apps instaladas', async (t) => {
  const apps = await listApps(true);
  console.log(`# ${process.platform}: ${apps.length} apps; ejemplo: ${apps.slice(0, 8).map((a) => a.name).join(', ')}`);
  if (process.platform === 'linux' && !apps.length) return t.skip('este Linux no tiene menú de apps');
  assert.ok(apps.length > 3);
  if (process.platform === 'win32') {
    assert.ok(apps.every((a) => a.appId || a.path));
    assert.ok(findApp('bloc de notas', apps) || findApp('explorador', apps) || findApp('configuracion', apps), 'alguna app de Windows conocida');
  }
  if (process.platform === 'darwin') assert.ok(findApp('calculadora', apps) && findApp('safari', apps));
});
