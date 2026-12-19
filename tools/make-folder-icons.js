// Genera assets/folders/<id>.png (512 px) y <id>.ico (16–256 px) desde src/folder-icons.js.
// Uso: node tools/make-folder-icons.js   (necesita Playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { ICONS, folderSVG, packIco } = require('../src/folder-icons');

const OUT = path.join(__dirname, '..', 'assets', 'folders');
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const render = async (svg, size) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  };
  for (const icon of ICONS) {
    const svg = folderSVG(icon);
    fs.writeFileSync(path.join(OUT, `${icon.id}.png`), await render(svg, 512));
    const pngs = [];
    for (const s of ICO_SIZES) pngs.push({ size: s, data: await render(svg, s) });
    fs.writeFileSync(path.join(OUT, `${icon.id}.ico`), packIco(pngs));
    console.log('✓', icon.id);
  }
  await browser.close();
})();
