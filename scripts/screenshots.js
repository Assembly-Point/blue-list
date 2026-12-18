// Regenerates the screenshots of the README and of bluelist.io/docs (docs/img/*.png) from the demo data.
//   node scripts/build-site.js && node scripts/screenshots.js
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('@playwright/test');

const root = path.join(__dirname, '..');
const out = path.join(root, 'docs', 'img');
const PORT = 4193; // not the "demo" preview port: another checkout may hold that one
const base = `http://localhost:${PORT}/demo/`;
const SHOTS = ['dashboard', 'table', 'gantt', 'kanban', 'mindmap', 'docs', 'journey'];

const listening = () => new Promise((resolve) => {
  const s = net.connect(PORT, 'localhost', () => { s.end(); resolve(true); });
  s.on('error', () => resolve(false));
});

(async () => {
  let server;
  if (!(await listening())) {
    server = spawn(process.execPath, [path.join(__dirname, 'build-demo.js'), '--serve-only'], { stdio: 'ignore', env: { ...process.env, PORT: String(PORT) } });
    while (!(await listening())) await new Promise((r) => setTimeout(r, 200));
  }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', locale: 'fr-CA' });
  page.on('pageerror', (e) => console.warn('page error:', e.message));
  await page.goto(base);
  await page.waitForURL(/dashboard/, { timeout: 90000 });
  fs.mkdirSync(out, { recursive: true });
  for (const name of SHOTS) {
    await page.goto(base + name, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(out, name + '.png') });
    console.log('docs/img/' + name + '.png');
  }
  await browser.close();
  if (server) server.kill();
})().catch((e) => { console.error(e); process.exit(1); });
