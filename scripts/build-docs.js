// Builds bluelist.io/docs from docs/guide/<lang>/*.md: English at /docs/, French at /docs/fr/.
// Called by build-site.js. The same Markdown files read fine on GitHub.
const fs = require('fs');
const path = require('path');

const source = path.join(__dirname, '..', 'docs', 'guide');
// Order of the menu; each name is <lang>/<name>.md and its first "# " line is the menu label.
const PAGES = ['index', 'getting-started', 'views', 'priorities', 'documents', 'assistant', 'sync', 'trello', 'self-hosting'];
const LANGS = { en: { base: '/docs/', other: 'fr', app: 'Open the app' }, fr: { base: '/docs/fr/', other: 'en', app: 'Ouvrir l’application' } };

const href = (lang, page) => LANGS[lang].base + (page === 'index' ? '' : page);
const slug = (text) => text.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function shell(lang, page, titles, body) {
  const l = LANGS[lang];
  const nav = PAGES.map((p) => `<a href="${href(lang, p)}"${p === page ? ' aria-current="page"' : ''}>${titles[p]}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${page === 'index' ? '' : titles[page] + ' · '}Blue List Docs</title>
<link rel="icon" type="image/svg+xml" href="/assets/icon.svg">
<script src="/components/shared/theme.js"></script>
<link rel="stylesheet" href="/components/docsite/docsite.css">
</head>
<body>
<header class="ds-top">
  <a class="ds-brand" href="/"><img src="/assets/icon.svg" alt="" width="28" height="28"><span><em>Blue</em> List</span></a>
  <a class="ds-link" href="${href(l.other, page)}" hreflang="${l.other}">${l.other.toUpperCase()}</a>
  <a class="ds-open" href="/app/">${l.app}</a>
</header>
<div class="ds-body">
  <nav class="ds-nav">${nav}</nav>
  <main class="ds-doc">${body}</main>
</div>
</body>
</html>
`;
}

/** `out` is dist/. */
function buildDocs(out) {
  const { marked } = require('marked');
  const renderer = new marked.Renderer();
  renderer.heading = function ({ tokens, depth }) {
    const html = this.parser.parseInline(tokens);
    return `<h${depth} id="${slug(html.replace(/<[^>]+>/g, ''))}">${html}</h${depth}>\n`;
  };
  for (const lang of Object.keys(LANGS)) {
    const read = (p) => fs.readFileSync(path.join(source, lang, `${p}.md`), 'utf8');
    const titles = Object.fromEntries(PAGES.map((p) => [p, /^# (.+)$/m.exec(read(p))[1].trim()]));
    const dir = path.join(out, LANGS[lang].base);
    fs.mkdirSync(dir, { recursive: true });
    for (const page of PAGES) {
      // On GitHub pages link each other as "views.md" and images as "../../img/x.png"; on the site, as routes.
      const md = read(page)
        .replace(/\]\(([a-z-]+)\.md(#[a-z0-9-]*)?\)/g, (m, p, hash) => `](${href(lang, p)}${hash || ''})`)
        .replace(/\]\(\.\.\/\.\.\/img\//g, '](/docs/img/');
      fs.writeFileSync(path.join(dir, `${page}.html`), shell(lang, page, titles, marked.parse(md, { renderer })));
    }
  }
}

module.exports = { buildDocs, PAGES, LANGS };
