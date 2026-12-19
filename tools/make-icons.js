// Genera assets/icon.png (512), assets/tray.png (32) y assets/trayTemplate.png (macOS) a partir del SVG de AIVOT.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const shot = async (size, file, bg, mono) => {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent"><div id="i" style="width:${size}px;height:${size}px;display:grid;place-items:center;${bg ? `background:${bg};border-radius:${size * 0.22}px` : ''}"><div id="b" style="width:${size * (bg ? 0.78 : 0.98)}px;height:${size * (bg ? 0.78 : 0.98)}px${mono ? ';filter:brightness(0)' : ''}"></div></div></body></html>`);
    await p.addScriptTag({ path: path.join(__dirname, '..', 'renderer', 'aivot.js') });
    await p.evaluate(() => { AIVOT.mount(document.getElementById('b'), { blink: false }); document.querySelector('svg').style.width = '100%'; document.querySelector('svg').style.height = '100%'; });
    await p.locator('#i').screenshot({ path: path.join(__dirname, '..', 'assets', file), omitBackground: true });
  };
  await shot(512, 'icon.png', 'linear-gradient(160deg,#1C5FC4,#081226)');
  await shot(32, 'tray.png');
  await shot(22, 'trayTemplate.png', null, true);
  await b.close();
})();
