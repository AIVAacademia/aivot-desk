// Graba el promo cuadro a cuadro: node record.js  → out/frames/*.jpg y out/sfx.json
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const FPS = 30;

// Copia del panel real para usarlo dentro del video, con el puente simulado
let html = fs.readFileSync(path.join(ROOT, 'renderer', 'panel.html'), 'utf8');
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
  .replace('href="panel.css">', 'href="../renderer/panel.css"><link rel="stylesheet" href="fonts/face.css"><style>*{animation:none!important;transition:none!important}</style>')
  .replace('<script src="aivot.js"></script>', '<script>window.aivot = parent.makeMock();</script><script src="../renderer/aivot.js"></script>')
  .replace('<script src="player.js"></script>', '<script src="../renderer/player.js"></script>')
  .replace('<script src="panel.js"></script>', '<script src="../renderer/panel.js"></script>');
fs.writeFileSync(path.join(__dirname, 'panel-frame.html'), html);
fs.writeFileSync(path.join(__dirname, 'fonts', 'face.css'), '@font-face{font-family:"Lexend";src:url(lexend-latin.woff2) format("woff2");font-weight:100 900}');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(8765);

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await page.clock.install({ time: new Date(2026, 11, 19, 15, 30, 0) });
  await page.goto('http://localhost:8765/promo/promo.html');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30000 });
  await page.clock.pauseAt(new Date(2026, 11, 19, 15, 31, 0));
  await page.evaluate(() => window.__go());
  let i = 0;
  const step = 1000 / FPS;
  let tAcc = 0;
  while (!(await page.evaluate(() => window.__done === true)) && i < FPS * 70) {
    const target = Math.round((i + 1) * step);
    await page.clock.runFor(target - tAcc);
    tAcc = target;
    await page.screenshot({ path: path.join(OUT, 'frames', String(i).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 });
    if (i % 150 === 0) console.log('frame', i);
    i++;
  }
  const sfx = await page.evaluate(() => window.__sfx || []);
  fs.writeFileSync(path.join(OUT, 'sfx.json'), JSON.stringify({ fps: FPS, frames: i, sfx }, null, 1));
  console.log('frames', i, 'sfx', sfx.length);
  await browser.close();
  server.close();
})();
