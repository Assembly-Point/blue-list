// API keys of the public API (/<app>/api/v1). One key per account: creating a new one replaces the old.
//   GET  /<app>/api/v1/key   a small page (signed in) that creates the key and shows it once, with the schema URL
//   POST /<app>/api/v1/key   creates or replaces the key (same site only), answers { key, schema, server }
//   DELETE /<app>/api/v1/key revokes it
// Only the SHA-256 of the secret part is kept, in the account's own store (bucket `apikey`, hidden from exports and
// wiped when the account's data is erased, so an erased account's key stops working too).

import { accountPart, formatKey, parseKey } from './api-v1-model.js';
import { allowedEmails } from './auth.js';

const BUCKET = 'apikey';
const ROW = 'current';

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomSecret() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(40));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/** The store that holds an account's key: the open app has one per Google account, /work and /life one each. */
function keyStore(env, appName, account) {
  const name = appName === 'app' ? `app:${account}` : appName === 'life' ? 'life' : 'main';
  return env.WORK_STORE.get(env.WORK_STORE.idFromName(name));
}

/** Creates (or replaces) the key of the signed-in person. Returns the key in clear, the only time it exists. */
export async function issueKey(env, appName, user) {
  const account = accountPart(appName, user);
  if (!account) throw new Error('no account id');
  const secret = randomSecret();
  const row = { hash: await sha256(secret), createdAt: new Date().toISOString(), user: { email: user.email, name: user.name || null, sub: user.sub || null } };
  await keyStore(env, appName, account).setValues(BUCKET, { [ROW]: row });
  return formatKey(appName, account, secret);
}

export async function revokeKey(env, appName, user) {
  await keyStore(env, appName, accountPart(appName, user)).setValues(BUCKET, { [ROW]: null });
}

/** When the key was made, without the key itself (the page shows whether one exists). */
export async function keyInfo(env, appName, user) {
  const row = await keyStore(env, appName, accountPart(appName, user)).getValue(BUCKET, ROW);
  return row ? { createdAt: row.createdAt } : null;
}

/**
 * The user a bearer key stands for in this app, or null. /work and /life also re-check the allowed addresses, like
 * the session cookie does, so removing someone from WORK_ALLOWED_EMAILS cuts their key too.
 */
export async function userOfKey(env, appName, raw) {
  const parsed = parseKey(raw);
  if (!parsed || parsed.app !== appName) return null;
  const row = await keyStore(env, appName, parsed.account).getValue(BUCKET, ROW);
  if (!row || typeof row.hash !== 'string') return null;
  if ((await sha256(parsed.secret)) !== row.hash) return null;
  const user = row.user || {};
  if (appName === 'app') {
    if (!user.sub || accountPart('app', user) !== parsed.account) return null;
  } else if (!allowedEmails(env).includes(String(user.email || '').toLowerCase())) return null;
  return user;
}

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * The key page: one button that creates the key, then the key, the schema URL and the three ChatGPT steps.
 * Dark by default (light follows the system), Lexend, no capitals.
 */
export function keyPage({ prefix, origin, info }) {
  const schema = `${origin}${prefix}/api/v1/openapi.json`;
  const mcp = `${origin}${prefix}/api/v1/mcp`;
  const existing = info ? `<p class="m" id="existing">Clé actuelle créée le ${escapeHtml(new Date(info.createdAt).toLocaleString('fr-CA', { timeZone: 'America/Toronto', dateStyle: 'long', timeStyle: 'short' }))}. En créer une nouvelle remplace l’ancienne.</p>` : '';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><meta name="robots" content="noindex"><title>Clé API · Blue List</title>
<link rel="icon" type="image/svg+xml" href="${prefix}/assets/icon.svg">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600&amp;display=swap"><style>
:root{color-scheme:dark light;--bg:#14171b;--card:#1d2228;--line:rgba(255,255,255,.09);--fg:#f1f4f7;--muted:#8b96a3;--accent:#4da3ff;--code:#0f1215}
@media (prefers-color-scheme:light){:root{--bg:#f3f6fa;--card:#fff;--line:rgba(20,30,45,.1);--fg:#141a22;--muted:#5f6b78;--code:#eef2f6}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:start center;padding:32px 16px;background:var(--bg);color:var(--fg);font:15px/1.5 Lexend,system-ui,sans-serif}
main{width:100%;max-width:560px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:28px 24px}
h1{margin:0 0 18px;font-size:22px;font-weight:600}h2{margin:22px 0 8px;font-size:16px;font-weight:600}
.m{color:var(--muted);margin:0 0 14px}
button{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:var(--accent);color:#fff;font:inherit;font-weight:500;cursor:pointer}
button.s{background:transparent;color:var(--fg)}button:hover{filter:brightness(1.08)}button:disabled{opacity:.5;cursor:default}
.row{display:flex;gap:8px;align-items:stretch;margin:6px 0 4px}
code{flex:1;min-width:0;display:block;padding:10px 12px;border-radius:10px;background:var(--code);border:1px solid var(--line);font:13px/1.4 ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere}
ol{margin:6px 0 0;padding-left:20px}li{margin:4px 0}
.e{color:#f87168}[hidden]{display:none!important}
svg{width:18px;height:18px;flex:none}
</style></head><body><main>
<h1>Clé API pour ChatGPT</h1>
${existing}
<button id="make" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M10.85 12.15 19 4M18 5l2 2M15 8l2 2"/></svg>${info ? 'Créer une nouvelle clé' : 'Créer la clé'}</button>
<p class="e" id="err" role="alert" hidden></p>
<section id="out" hidden>
<h2>Votre clé (affichée une seule fois)</h2>
<div class="row"><code id="key"></code><button class="s" type="button" data-copy="key" aria-label="Copier la clé"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>Copier</button></div>
</section>
<h2>Schéma OpenAPI</h2>
<div class="row"><code id="schema">${escapeHtml(schema)}</code><button class="s" type="button" data-copy="schema" aria-label="Copier l’adresse du schéma"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>Copier</button></div>
<h2>Dans ChatGPT</h2>
<ol>
<li>Explorer les GPT, Créer, onglet Configurer, Créer une action.</li>
<li>Importer depuis une URL : collez l’adresse du schéma.</li>
<li>Authentification : clé API, type Bearer, collez la clé.</li>
</ol>
<h2>Connecteur MCP (ChatGPT, Claude)</h2>
<div class="row"><code id="mcp">${escapeHtml(mcp)}</code><button class="s" type="button" data-copy="mcp" aria-label="Copier l’adresse MCP"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>Copier</button></div>
<ol>
<li>Ajoutez un serveur MCP avec cette adresse.</li>
<li>Authentification : en-tête Authorization, « Bearer » suivi de la clé.</li>
</ol>
</main><script>
(function () {
  var make = document.getElementById('make');
  var err = document.getElementById('err');
  make.addEventListener('click', function () {
    make.disabled = true;
    err.hidden = true;
    fetch(location.pathname, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.json().then(function (b) { if (!r.ok) throw new Error(b.error || r.status); return b; }); })
      .then(function (b) {
        document.getElementById('key').textContent = b.key;
        document.getElementById('out').hidden = false;
        var old = document.getElementById('existing');
        if (old) old.hidden = true;
        make.lastChild.textContent = 'Créer une nouvelle clé';
      })
      .catch(function (e) { err.textContent = 'La clé n’a pas pu être créée (' + e.message + '). Réessayez.'; err.hidden = false; })
      .then(function () { make.disabled = false; });
  });
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var text = document.getElementById(b.getAttribute('data-copy')).textContent;
      navigator.clipboard.writeText(text).then(function () {
        var label = b.lastChild;
        var was = label.textContent;
        label.textContent = 'Copié';
        setTimeout(function () { label.textContent = was; }, 1500);
      });
    });
  });
})();
</script></body></html>`;
}
