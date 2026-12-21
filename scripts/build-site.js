// Copies the deployable site into dist/ for `wrangler deploy` (assets.directory in wrangler.jsonc).
// Run after stamp-build.js and version-assets.js, which rewrite the checkout in place.
//   node scripts/build-site.js
const fs = require('fs');
const path = require('path');
const { buildDemo } = require('./build-demo.js');
const { buildDocs } = require('./build-docs.js');
const { bundleSite } = require('./bundle-site.js');
const { loadConfig } = require('./configure.js');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist');

// Dev-only folders and files: never served.
const SKIP = new Set([
  'node_modules', '.git', '.github', '.claude', '.cursor', '.tokenade', '.idea', '.dev-cert', '.fastembed_cache',
  'dist', 'tmp', 'coverage', 'e2e', 'test', 'test-results', 'playwright-report', 'sandbox', 'scripts', 'setup',
  'handoffs', 'workers', 'worker', 'wrangler.jsonc', 'package.json', 'package-lock.json', 'playwright.config.js',
  'setup-bluelist.bat', 'AGENTS.md', 'CLAUDE.md', 'trello-api-config.js', 'blue-list.config.json',
  '.overnight', '.githooks', '.gitattributes', '.gitignore', 'CONTRIBUTING.md', 'SECURITY.md'
]);

// The pages name the upstream site in their metadata (og:url, canonical, sitemap). A copy served from another
// siteDomain (blue-list.config.json) gets its own address there instead.
const UPSTREAM = 'https://bluelist.io';
const SITE = 'https://' + loadConfig().siteDomain;
function rebase(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { rebase(file); continue; }
    if (!/\.(html|xml|txt|json|webmanifest)$/.test(entry.name)) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (text.includes(UPSTREAM)) fs.writeFileSync(file, text.split(UPSTREAM).join(SITE));
  }
}

function copy(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (from === root && SKIP.has(entry.name)) continue;
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copy(src, dst);
    else if (entry.isFile()) fs.copyFileSync(src, dst);
  }
}

// Minify JS/CSS in dist/ only (sources stay readable). Classic-script semantics are kept: no bundling,
// no top-level renaming, so globals and load order are unchanged. A file esbuild cannot parse is shipped as is.
function minify(dir) {
  const esbuild = require('esbuild');
  let before = 0;
  let after = 0;
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const file = path.join(d, entry.name);
      if (entry.isDirectory()) { walk(file); continue; }
      const loader = entry.name.endsWith('.js') && !entry.name.endsWith('.min.js') ? 'js' : entry.name.endsWith('.css') && !entry.name.endsWith('.min.css') ? 'css' : '';
      if (!loader) continue;
      const code = fs.readFileSync(file, 'utf8');
      try {
        const res = esbuild.transformSync(code, { loader, minify: true, legalComments: 'none', target: 'es2020' });
        before += code.length;
        after += res.code.length;
        fs.writeFileSync(file, res.code);
      } catch (e) { console.warn('Not minified: ' + path.relative(dir, file)); }
    }
  };
  walk(dir);
  console.log('Minified JS/CSS: ' + Math.round(before / 1024) + ' KB -> ' + Math.round(after / 1024) + ' KB');
}

// Pages revalidate on every visit; assets are cached an hour (a deploy changes their ?v= URL, so pages pick up new ones at once).
// Every file gets the baseline security headers. No X-Frame-Options: Trello embeds the Power-Up pages, so only the
// pages that are never embedded (the landing page and the legal pages) forbid framing.
const HEADERS = `/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), geolocation=(), payment=(), usb=()
/privacy*
  X-Frame-Options: DENY
/terms*
  X-Frame-Options: DENY
/about*
  X-Frame-Options: DENY
/*.html
  Cache-Control: public, max-age=0, must-revalidate
/components/*
  Cache-Control: public, max-age=3600
/assets/*
  Cache-Control: public, max-age=86400
/brand/*
  Cache-Control: public, max-age=86400
/app/components/*
  Cache-Control: public, max-age=3600
/app/assets/*
  Cache-Control: public, max-age=86400
/demo/components/*
  Cache-Control: public, max-age=3600
/demo/assets/*
  Cache-Control: public, max-age=86400
# Loaded without ?v= by the data Worker's pages: always revalidated, so a deploy shows at once.
/app/components/work/*
  ! Cache-Control
  Cache-Control: no-cache
# Named by their content (bundle-site.js): never asked for twice.
/components/b/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/app/components/b/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/demo/components/b/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`;

fs.rmSync(out, { recursive: true, force: true });
copy(root, out);
if (!process.env.NO_MINIFY) minify(out);
if (!process.env.NO_BUNDLE) bundleSite(out);
// After bundling: the demo pages load the same files. Before the rename: the demo keeps docs.html.
buildDemo(out);
// bluelist.io/docs is the documentation; the Documents view moves aside and worker/index.js picks between them.
fs.renameSync(path.join(out, 'docs.html'), path.join(out, 'documents.html'));
buildDocs(out);
if (!process.env.NO_MINIFY) minify(path.join(out, 'docs'));
// The open app asks for these under /app/: a second copy lets Cloudflare answer without running a Worker.
for (const name of ['components', 'assets', 'build-info.json']) {
  fs.cpSync(path.join(out, name), path.join(out, 'app', name), { recursive: true });
}
if (SITE !== UPSTREAM) rebase(out);
fs.writeFileSync(path.join(out, '_headers'), HEADERS);
if (!fs.existsSync(path.join(out, 'index.html'))) throw new Error('dist/index.html is missing');
console.log('Site copied to dist/');
