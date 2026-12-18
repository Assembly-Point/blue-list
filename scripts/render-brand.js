// Renders every raster copy of the logo from assets/icon.svg: assets/icon.png, favicon.ico,
// assets/apple-touch-icon.png and the link preview assets/og.png. Run after changing the mark, the
// wordmark colours or the tagline: npm run render:brand
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const root = path.join(__dirname, '..');
const assets = path.join(root, 'assets');
const icon = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(assets, 'icon.svg')).toString('base64');
const css = fs.readFileSync(path.join(root, 'components', 'shared', 'brand.css'), 'utf8');
const font = 'https://fonts.googleapis.com/css2?family=Lexend:wght@400;700&display=swap';

const square = (size, fill = 1, background = 'transparent') =>
  `<style>body{margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${background}}
img{width:${size * fill}px;height:${size * fill}px}</style><img src="${icon}">`;

const og = `<html data-color-mode="light"><link rel="stylesheet" href="${font}"><style>${css}
body{margin:0;width:1200px;height:630px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff}
div{display:flex;align-items:center;gap:40px}img{width:220px;height:220px}.bl-word{font-size:150px}
p{margin:48px 0 0;font:400 38px Lexend,'Segoe UI',sans-serif;color:#52607A}</style>
<div><img src="${icon}"><span class="bl-word"><em>Blue</em> List</span></div><p>Vos tâches, enfin sous un ciel dégagé.</p>`;

// An .ico holding one PNG image (every current browser reads it).
function ico(png, size) {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head.writeUInt8(size, 6);
  head.writeUInt8(size, 7);
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

(async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'msedge' }));
  const shot = async (html, width, height = width) => {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(html, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot({ omitBackground: true });
    await page.close();
    return png;
  };
  fs.writeFileSync(path.join(assets, 'icon.png'), await shot(square(144), 144));
  // WebP copy of the same raster, for the app's own images.
  require('child_process').execFileSync('convert', [path.join(assets, 'icon.png'), 'webp:' + path.join(assets, 'icon.webp')]);
  fs.writeFileSync(path.join(root, 'favicon.ico'), ico(await shot(square(144), 144), 144));
  // iOS paints transparency black, so the home-screen icon alone sits on white.
  fs.writeFileSync(path.join(assets, 'apple-touch-icon.png'), await shot(square(180, 0.82, '#fff'), 180));
  fs.writeFileSync(path.join(assets, 'og.png'), await shot(og, 1200, 630));
  await browser.close();
})();
