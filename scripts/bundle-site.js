// Joins the ~180 scripts and ~30 stylesheets of each page of dist/ into a few content-named files under
// components/b/, cached for a year. Run by build-site.js after minify; the sources stay one file each.
// Classic scripts joined in order keep their globals, so nothing is renamed or wrapped.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// These find their own <script> tag to load a sibling file: they stay separate.
const ALONE = /components\/shared\/(?:debug-log|insert-gap)\.js/;
// Chunks are cut where the set of views using a file changes, so views share them in the browser cache.
const VIEWS = ['dashboard', 'gantt', 'table', 'kanban', 'mindmap', 'calendar', 'docs', 'notes', 'journey'];
// A chunk smaller than this joins the previous one: a request costs more than the bytes it would share.
const MIN_CHUNK = 40 * 1024;

const TAG = /<script src="(\.\/components\/[^"]+)"><\/script>|<link rel="stylesheet" href="(\.\/components\/[^"]+)"\s*\/?>/g;
const GAP = /^(?:\s|<!--[\s\S]*?-->)*$/;

const bare = (url) => url.replace(/[?#].*$/, '').replace(/^\.\//, '');

/** Runs of local tags with only blanks and comments between them. */
function segments(html) {
  const found = [];
  let current = null;
  TAG.lastIndex = 0;
  for (let m = TAG.exec(html); m; m = TAG.exec(html)) {
    const url = m[1] || m[2];
    if (ALONE.test(url)) { current = null; continue; }
    if (!current || !GAP.test(html.slice(current.end, m.index))) {
      current = { start: m.index, end: 0, js: [], css: [] };
      found.push(current);
    }
    current.end = m.index + m[0].length;
    current[m[1] ? 'js' : 'css'].push(url);
  }
  return found.filter((s) => s.js.length + s.css.length > 1);
}

/** Local @import becomes the file's text at the same place (same cascade); remote ones must lead the file. */
function inlineCss(out, file, remote) {
  const css = fs.readFileSync(path.join(out, file), 'utf8').replace(/^@charset[^;]*;/, '');
  return css.replace(/@import\s*(?:url\()?\s*(["'])(.*?)\1\s*\)?\s*;/g, (all, q, url) => {
    if (/^(?:https?:)?\/\//.test(url)) { remote.add(all); return ''; }
    return inlineCss(out, path.posix.join(path.posix.dirname(file), bare(url)), remote);
  });
}

function chunks(out, urls, signature) {
  const groups = [];
  for (const url of urls) {
    const file = bare(url);
    const key = signature.get(file) || '';
    const size = fs.statSync(path.join(out, file)).size;
    const last = groups[groups.length - 1];
    if (last && last.key === key) { last.urls.push(url); last.size += size; }
    else groups.push({ key, urls: [url], size });
  }
  const merged = [];
  for (const group of groups) {
    const last = merged[merged.length - 1];
    if (last && (group.size < MIN_CHUNK || last.size < MIN_CHUNK)) { last.urls.push(...group.urls); last.size += group.size; }
    else merged.push(group);
  }
  return merged.map((g) => g.urls);
}

function write(out, urls, kind) {
  let body;
  if (kind === 'js') {
    body = urls.map((u) => fs.readFileSync(path.join(out, bare(u)), 'utf8').replace(/\s+$/, '')).join('\n;\n');
  } else {
    const remote = new Set();
    const text = urls.map((u) => inlineCss(out, bare(u), remote)).join('\n');
    body = [...remote].join('') + text;
  }
  const hash = crypto.createHash('sha1').update('v2' + body).digest('hex').slice(0, 12);
  fs.mkdirSync(path.join(out, 'components', 'b'), { recursive: true });
  fs.writeFileSync(path.join(out, 'components', 'b', `${hash}.${kind}`), body);
  // data-files: assistant-dock-boot.js must know what the page already holds.
  const files = `data-files="${urls.join(' ')}"`;
  return kind === 'js'
    ? `<script src="./components/b/${hash}.js" ${files}></script>`
    : `<link rel="stylesheet" href="./components/b/${hash}.css" ${files} />`;
}

// A deploy removes the previous chunks: a page older than it (open tab, hidden view, deploy under way) gets a
// 404 and then fails on every missing global. Stop there and load the page again, at most once a minute.
const STALE_GUARD = '<script>addEventListener("error",function(e){var t=e.target,u=t&&(t.src||t.href),k="tp-stale";'
  + 'if(!/\\/components\\/b\\//.test(u||""))return;try{if(Date.now()-sessionStorage.getItem(k)<6e4)return;'
  + 'sessionStorage.setItem(k,Date.now())}catch(x){return}stop();location.reload()},true)</script>';

/** `out` is dist/ before the demo and /app copies are made. */
function bundleSite(out) {
  const pages = fs.readdirSync(out).filter((n) => n.endsWith('.html'));
  const signature = new Map();
  for (const view of VIEWS) {
    if (!pages.includes(`${view}.html`)) continue;
    for (const s of segments(fs.readFileSync(path.join(out, `${view}.html`), 'utf8'))) {
      for (const url of s.js.concat(s.css)) signature.set(bare(url), `${signature.get(bare(url)) || ''} ${view}`);
    }
  }
  for (const page of pages) {
    const file = path.join(out, page);
    let html = fs.readFileSync(file, 'utf8');
    const found = segments(html);
    for (const s of found.reverse()) {
      const tags = (s.css.length ? chunks(out, s.css, signature).map((c) => write(out, c, 'css')) : [])
        .concat(s.js.length ? chunks(out, s.js, signature).map((c) => write(out, c, 'js')) : []);
      html = html.slice(0, s.start) + tags.join('\n  ') + html.slice(s.end);
    }
    if (found.length) html = html.replace(/<head(\s[^>]*)?>/i, (head) => `${head}\n  ${STALE_GUARD}`);
    fs.writeFileSync(file, html);
  }
}

module.exports = { bundleSite, segments };
