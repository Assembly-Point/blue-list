'use strict';

/**
 * Applies blue-list.config.json (name, domains, Trello key) to the files that need its values.
 *   node scripts/configure.js          rewrite the generated blocks
 *   node scripts/configure.js --check  exit 1 when a file is out of date (CI, tests)
 * Each target file holds `configure:start <block>` ... `configure:end` lines; only the lines between them change,
 * so the comments and settings around them stay hand-written.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const CONFIG_FILE = path.join(ROOT, 'blue-list.config.json');
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const APP_PATHS = ['work', 'life'];

function fail(msg) {
  throw new Error('blue-list.config.json: ' + msg);
}

/** The config with defaults filled in; throws on a value that would deploy something broken. */
function validate(raw) {
  const c = { redirectDomains: [], trelloAppKey: '', timezone: 'UTC', trelloBoardApps: null, ...raw };
  if (!c.appName || typeof c.appName !== 'string') fail('appName is required');
  if (typeof c.appAuthor !== 'string') fail('appAuthor must be a string');
  if (!/^[\w.-]+\/[\w.-]+$/.test(c.repository || '')) fail('repository must look like owner/name');
  if (!HOST.test(c.siteDomain || '')) fail('siteDomain must be a domain name like example.com');
  if (!Array.isArray(c.redirectDomains) || !c.redirectDomains.every((d) => HOST.test(d))) fail('redirectDomains must be a list of domain names');
  if (!/^([a-f0-9]{32})?$/.test(c.trelloAppKey)) fail('trelloAppKey must be the 32-character key from trello.com/power-ups/admin, or ""');
  if (!c.timezone || typeof c.timezone !== 'string') fail('timezone must be an IANA name like America/Toronto');
  const a = c.trelloBoardApps;
  if (a !== null) {
    if (typeof a !== 'object' || !HOST.test(a.domain || '')) fail('trelloBoardApps.domain must be a domain name, or set trelloBoardApps to null');
    if (!Array.isArray(a.paths) || !a.paths.length || !a.paths.every((p) => APP_PATHS.includes(p))) fail('trelloBoardApps.paths must list "work" and/or "life"');
    if (a.paths.includes('life') && !/^[A-Za-z0-9]{8,24}$/.test(a.lifeBoardId || '')) fail('trelloBoardApps.lifeBoardId is required for "life"');
  }
  return c;
}

function loadConfig(file = CONFIG_FILE) {
  return validate(JSON.parse(fs.readFileSync(file, 'utf8')));
}

const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const j = (v) => JSON.stringify(v);

/** Every generated block: file -> block name -> lines (without indent). */
const TARGETS = {
  'wrangler.jsonc': {
    routes: (c) => [
      '"routes": [',
      ...[c.siteDomain, ...c.redirectDomains].map((d, i, all) =>
        `  { "pattern": ${j(d)}, "custom_domain": true }${i < all.length - 1 ? ',' : ''}`),
      '],',
    ],
  },
  'workers/trello-sheet-sync/wrangler.jsonc': {
    vars: (c) => {
      const vars = { TIMEZONE: c.timezone, WORK_ASSETS_ORIGIN: 'https://' + c.siteDomain };
      const a = c.trelloBoardApps;
      if (a && a.paths.includes('life')) vars.LIFE_BOARD_ID = a.lifeBoardId;
      const keys = Object.keys(vars);
      return ['"vars": {', ...keys.map((k, i) => `  ${j(k)}: ${j(vars[k])}${i < keys.length - 1 ? ',' : ''}`), '},'];
    },
    routes: (c) => {
      const a = c.trelloBoardApps;
      if (!a) return ['"routes": [],'];
      const rows = a.paths.flatMap((p) => [`${a.domain}/${p}`, `${a.domain}/${p}/*`])
        .map((pattern, i, all) => `  { "pattern": ${j(pattern)}, "zone_name": ${j(a.domain)} }${i < all.length - 1 ? ',' : ''}`);
      return ['"routes": [', ...rows, '],'];
    },
  },
  'components/shared/brand.js': {
    site: (c) => [
      'var SITE = {',
      `  appName: ${q(c.appName)},`,
      `  appAuthor: ${q(c.appAuthor)},`,
      `  repository: ${q(c.repository)},`,
      `  siteOrigin: ${q('https://' + c.siteDomain)},`,
      `  trelloAppKey: ${q(c.trelloAppKey)},`,
      '};',
    ],
  },
  'workers/trello-sheet-sync/src/work/trello-sync.js': {
    trelloAppKey: (c) => [`export const TRELLO_APP_KEY = ${q(c.trelloAppKey)};`],
  },
};

/** The file's text with each of its blocks regenerated; line endings and indentation are kept. */
function render(text, blocks, config) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  for (const [name, gen] of Object.entries(blocks)) {
    const start = lines.findIndex((l) => new RegExp(`configure:start ${name}\\b`).test(l));
    if (start < 0) throw new Error(`missing "configure:start ${name}" marker`);
    const end = lines.findIndex((l, i) => i > start && /configure:end\b/.test(l));
    if (end < 0) throw new Error(`missing "configure:end" after "configure:start ${name}"`);
    const indent = lines[start].match(/^\s*/)[0];
    lines.splice(start + 1, end - start - 1, ...gen(config).map((l) => indent + l));
  }
  return lines.join(eol);
}

/** [{ file, before, after }] for every target; `after` is what the config asks for. */
function plan(config, root = ROOT) {
  return Object.entries(TARGETS).map(([file, blocks]) => {
    const before = fs.readFileSync(path.join(root, file), 'utf8');
    let after;
    try { after = render(before, blocks, config); } catch (e) { throw new Error(`${file}: ${e.message}`); }
    return { file, before, after };
  });
}

function main(argv) {
  const check = argv.includes('--check');
  const changes = plan(loadConfig()).filter((p) => p.before !== p.after);
  if (check) {
    if (!changes.length) { console.log('configure: every file matches blue-list.config.json'); return 0; }
    console.error('configure: out of date, run `npm run configure`:\n  ' + changes.map((p) => p.file).join('\n  '));
    return 1;
  }
  for (const p of changes) fs.writeFileSync(path.join(ROOT, p.file), p.after);
  console.log(changes.length ? 'configure: updated\n  ' + changes.map((p) => p.file).join('\n  ') : 'configure: nothing to change');
  return 0;
}

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 1; }
}

module.exports = { validate, loadConfig, render, plan, TARGETS, CONFIG_FILE };
