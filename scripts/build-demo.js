// Builds dist/demo/: the app pages running on in-browser demo data (no sign-in, nothing sent anywhere).
// Called by build-site.js. Alone, `node scripts/build-demo.js --serve` builds the site and serves dist/.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const TRELLO_SDK = '<script src="https://p.trellocdn.com/power-up.min.js"></script>';
const INJECT = '<script>window.__WORK__={"board":"bdemo","member":"udemo","user":{"email":"","name":"Vous"},"app":"demo"};</script>'
  + '<script src="./backend.js"></script><script src="./components/work/work-sdk.js"></script>';

/** The start page fills the demo with the same seeder as Settings, using the scripts Settings loads for it. */
function startPage() {
  const settings = fs.readFileSync(path.join(root, 'settings.html'), 'utf8');
  const tags = settings.match(/<script src="\.\/components\/[^"]+"><\/script>/g) || [];
  const last = tags.findIndex((tag) => tag.includes('/demo-blueberry.js'));
  if (last < 0) throw new Error('settings.html no longer loads demo-blueberry.js');
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Blue List · Démo</title><link rel="icon" type="image/svg+xml" href="./assets/icon.svg">
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:16px;font:16px Lexend,system-ui,sans-serif;background:#fff;color:#172b4d}
@media (prefers-color-scheme:dark){body{background:#1d2125;color:#dee4ea}}img{width:72px}progress{width:220px;accent-color:#2563EB}</style></head>
<body><img src="./assets/icon.svg" alt=""><p id="msg" role="status">Préparation de la démo…</p><progress id="bar" max="6" value="0"></progress>
<script>window.__DEMO_START__=true;</script>
${INJECT}
${tags.slice(0, last + 1).join('\n')}
<script>
(function () {
  var store = window.__demoStore;
  if (store.isSeeded()) return location.replace('./dashboard');
  var steps = ['Listes', 'Lieux et personnes', 'Objectifs', 'Cartes', 'Entités', 'Documents'];
  DemoBlueberry.create(TrelloPowerUp.iframe(), function (step) { document.getElementById('bar').value = steps.indexOf(step) + 1; })
    .then(function () { store.markSeeded(); location.replace('./dashboard'); })
    .catch(function (err) {
      console.error('Demo failed', err);
      document.getElementById('msg').textContent = 'La démo n’a pas pu démarrer. Rechargez la page.';
    });
})();
</script></body></html>
`;
}

/** `out` is dist/, already holding the site (components, assets). */
function buildDemo(out) {
  const demo = path.join(out, 'demo');
  fs.mkdirSync(demo, { recursive: true });
  for (const name of fs.readdirSync(out)) {
    if (!name.endsWith('.html') || name === 'index.html') continue;
    const html = fs.readFileSync(path.join(out, name), 'utf8');
    fs.writeFileSync(path.join(demo, name), html.split(TRELLO_SDK).join(INJECT));
  }
  for (const name of ['components', 'assets', 'build-info.json']) {
    if (fs.existsSync(path.join(out, name))) fs.cpSync(path.join(out, name), path.join(demo, name), { recursive: true });
  }
  fs.writeFileSync(path.join(demo, 'index.html'), startPage());
  require('esbuild').buildSync({
    entryPoints: [path.join(__dirname, 'demo', 'backend.mjs')],
    outfile: path.join(demo, 'backend.js'),
    bundle: true,
    format: 'iife',
    target: 'es2020',
    charset: 'utf8',
    minify: !process.env.NO_MINIFY,
  });
}

/** Local look at dist/ with the same clean URLs as Cloudflare (/demo/dashboard -> dashboard.html). */
function serve(dir, port) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
  require('http').createServer((req, res) => {
    let file = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(dir)) file = dir;
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    else if (!fs.existsSync(file)) file += '.html';
    fs.readFile(file, (err, data) => {
      res.writeHead(err ? 404 : 200, { 'content-type': `${types[path.extname(file)] || 'application/octet-stream'}; charset=utf-8`, 'cache-control': 'no-store' });
      res.end(err ? 'Not found' : data);
    });
  }).listen(port, () => console.log(`http://localhost:${port}/`));
}

module.exports = { buildDemo };

if (require.main === module) {
  const only = process.argv.includes('--serve-only'); // dist/ is already built
  if (!only) require('./build-site.js');
  if (only || process.argv.includes('--serve')) serve(path.join(root, 'dist'), Number(process.env.PORT) || 4174);
}
