// API keys of the public API (/<app>/api/v1). One key per account: creating a new one replaces the old.
//   GET  /<app>/api/v1/key   a small page (signed in) that creates the key and shows it once, with the schema URL
//   POST /<app>/api/v1/key   creates or replaces the key (same site only), answers { key, schema, server }
//   DELETE /<app>/api/v1/key revokes it
// Only the SHA-256 of the secret part is kept, in the account's own store (bucket `apikey`, hidden from exports and
// wiped when the account's data is erased, so an erased account's key stops working too).

import { accountPart, formatKey, parseKey } from './api-v1-model.js';
import { allowedEmails } from './auth.js';
import { escapeHtml, pageShell } from './page-shell.js';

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

/**
 * The key page: one button that creates the key, then the key, the schema URL and the three ChatGPT steps.
 * `grants`: the applications connected with OAuth (null where OAuth is not offered).
 */
export function keyPage({ prefix, origin, info, grants = null }) {
  const day = (iso) => new Date(iso).toLocaleDateString('fr-CA', { timeZone: 'America/Toronto', dateStyle: 'long' });
  const connected = grants && grants.length
    ? `<h2>Applications connectées</h2>${grants.map((g) => `<div class="row"><code>${escapeHtml(g.name)} · ${escapeHtml(day(g.createdAt))}</code><button class="s" type="button" data-revoke="${escapeHtml(g.id)}">Déconnecter</button></div>`).join('')}`
    : '';
  const steps = grants
    ? '<li>claude.ai ou ChatGPT : ajoutez un connecteur avec cette adresse, puis autorisez-le.</li>\n<li>Autre client : en-tête Authorization, « Bearer » suivi de la clé.</li>'
    : '<li>Ajoutez un serveur MCP avec cette adresse.</li>\n<li>Authentification : en-tête Authorization, « Bearer » suivi de la clé.</li>';
  const schema = `${origin}${prefix}/api/v1/openapi.json`;
  const mcp = `${origin}${prefix}/api/v1/mcp`;
  const existing = info ? `<p class="m" id="existing">Clé actuelle créée le ${escapeHtml(new Date(info.createdAt).toLocaleString('fr-CA', { timeZone: 'America/Toronto', dateStyle: 'long', timeStyle: 'short' }))}. En créer une nouvelle remplace l’ancienne.</p>` : '';
  return pageShell({ title: 'Clé API · Blue List', prefix, body: `<h1>Clé API pour ChatGPT</h1>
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
${steps}
</ol>
${connected}
<script>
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
  document.querySelectorAll('[data-revoke]').forEach(function (b) {
    b.addEventListener('click', function () {
      b.disabled = true;
      fetch(location.pathname + '?grant=' + b.getAttribute('data-revoke'), { method: 'DELETE' }).then(function (r) {
        if (r.ok) b.parentNode.remove();
        else b.disabled = false;
      }, function () { b.disabled = false; });
    });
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
</script>` });
}
