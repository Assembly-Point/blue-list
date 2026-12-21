// The two pages of the OAuth sign-in (oauth.js): "allow this application?" and "this request cannot be used".
// Same shell as the API key page.

import { escapeHtml, pageShell } from './page-shell.js';

export function consentPage({ client, params, user, action }) {
  const url = new URL(params.redirect_uri);
  // Shown so a look-alike name cannot hide where the access goes.
  const target = url.host || `${url.protocol}//`;
  const hidden = Object.entries(params)
    .filter(([, value]) => value)
    .map(([key, value]) => `<input type="hidden" name="${key}" value="${escapeHtml(value)}">`)
    .join('');
  return pageShell({
    title: 'Autoriser · Blue List',
    prefix: '/app',
    body: `<h1>Autoriser « ${escapeHtml(client.name)} » ?</h1>
<p>Cette application pourra lire, créer et modifier vos tâches. Elle ne peut pas les supprimer.</p>
<p class="m">Compte : ${escapeHtml(user.email)} · <a href="/app/api/auth/google/add">changer</a><br>Retour vers : ${escapeHtml(target)}</p>
<form method="post" action="${action}">${hidden}<input type="hidden" name="account" value="${escapeHtml(user.email)}">
<div class="row"><button name="decision" value="allow">Autoriser</button><button class="s" name="decision" value="deny">Refuser</button></div></form>`,
  });
}

export function oauthErrorPage(message) {
  return pageShell({ title: 'Connexion impossible · Blue List', prefix: '/app', body: `<h1>Connexion impossible</h1><p>${escapeHtml(message)}</p>` });
}
