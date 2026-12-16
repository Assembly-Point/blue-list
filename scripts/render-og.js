// Renders the link-preview image (assets/og.png) and the home-screen icon (assets/apple-touch-icon.png)
// from assets/icon.svg. Run after changing the icon or the tagline: node scripts/render-og.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const assets = path.join(__dirname, '..', 'assets');
const icon = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(assets, 'icon.svg')).toString('base64');
const font = 'https://fonts.googleapis.com/css2?family=Lexend:wght@400;600;700&display=swap';

const og = `<link rel="stylesheet" href="${font}"><style>
body{margin:0;width:1200px;height:630px;display:flex;flex-direction:column;align-items:center;justify-content:center;
background:#161B22;color:#fff;font-family:Lexend,'Segoe UI',sans-serif;text-align:center}
img{width:230px;height:230px}h1{margin:28px 0 8px;font-size:92px;font-weight:700;letter-spacing:-.02em}
p{margin:0;font-size:36px;color:#9CCBFF}</style>
<img src="${icon}"><h1>Blue List</h1><p>Vos tâches, enfin sous un ciel dégagé.</p>`;
const touch = `<style>body{margin:0;width:180px;height:180px;display:grid;place-items:center;background:#161B22}
img{width:144px;height:144px}</style><img src="${icon}">`;

(async () => {
  const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'msedge' }));
  for (const [name, html, width, height] of [['og.png', og, 1200, 630], ['apple-touch-icon.png', touch, 180, 180]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(html, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(assets, name) });
  }
  await browser.close();
})();
