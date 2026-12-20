// Public roadmap ideas and votes (bluelist.io/roadmap). Pure logic, no Cloudflare imports, so it runs under Node tests.
// The state lives in one Durable Object row (WorkStore.roadmapApply); a voter is an anonymous id the browser
// keeps in localStorage, so a vote is one per browser, not one per person.

import { rateLimited, tooMany } from './security.js';

export const STATUSES = ['idea', 'planned', 'progress', 'done'];
export const LIMITS = { title: 120, body: 600, ideasPerVoter: 5 };

/** Starter ideas, shown on a fresh board. Their status changes here, in code, when the work moves. */
export const SEED = [
  { id: 'seed-calendar', title: 'Vue Calendrier', body: 'Voir les tâches par jour, semaine et mois, et les déplacer par glisser-déposer.', status: 'planned' },
  { id: 'seed-phone-table', title: 'Tableau en cartes sur téléphone', body: 'Une liste de cartes (objet, statut, échéance) au lieu de la grille qui défile.', status: 'planned' },
  { id: 'seed-history', title: 'Annuler et rétablir dans toutes les vues', body: 'Ctrl+Z partout, avec l’historique des changements.', status: 'progress' },
  { id: 'seed-url', title: 'Filtres et recherche dans l’adresse', body: 'Un lien qui rouvre la même vue, les mêmes filtres et la même recherche.', status: 'idea' },
  { id: 'seed-queue', title: 'File d’attente de messages dans l’assistant', body: 'Écrire plusieurs messages sans attendre la réponse du premier.', status: 'idea' },
];

export function emptyState() {
  return { seeded: false, ideas: {}, votes: {} };
}

function seedIfNeeded(state, now) {
  if (state.seeded) return false;
  SEED.forEach((s, i) => {
    state.ideas[s.id] = { id: s.id, title: s.title, body: s.body, status: s.status, createdAt: now - (SEED.length - i) * 1000 };
    state.votes[s.id] = [];
  });
  state.seeded = true;
  return true;
}

export function validVoter(v) {
  return typeof v === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(v);
}

function clean(text, max) {
  return String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, max);
}

function view(state, idea, voter) {
  const voters = state.votes[idea.id] || [];
  return { id: idea.id, title: idea.title, body: idea.body, status: idea.status, votes: voters.length, voted: voters.includes(voter), mine: idea.author === voter, createdAt: idea.createdAt };
}

/** Most votes first, newest first among equals. */
function listIdeas(state, voter) {
  return Object.values(state.ideas)
    .map((idea) => view(state, idea, voter))
    .sort((a, b) => b.votes - a.votes || b.createdAt - a.createdAt);
}

/**
 * Applies one operation to the state. Returns { result, changed }; a refused operation is { result: { error } }.
 * op: { type: 'list' } | { type: 'add', title, body } | { type: 'vote', id }, each with the caller's `voter`.
 */
export function applyRoadmap(state, op, now = Date.now(), rand = Math.random) {
  let changed = seedIfNeeded(state, now);
  const voter = op.voter;
  if (op.type === 'list') return { result: { ideas: listIdeas(state, voter) }, changed };

  if (op.type === 'add') {
    const title = clean(op.title, LIMITS.title);
    const body = clean(op.body, LIMITS.body);
    if (title.length < 3) return { result: { error: 'title_short' }, changed };
    const lower = title.toLowerCase();
    if (Object.values(state.ideas).some((i) => i.title.toLowerCase() === lower)) return { result: { error: 'duplicate' }, changed };
    if (Object.values(state.ideas).filter((i) => i.author === voter).length >= LIMITS.ideasPerVoter) return { result: { error: 'too_many' }, changed };
    const id = 'i-' + now.toString(36) + Math.floor(rand() * 36 ** 4).toString(36).padStart(4, '0');
    state.ideas[id] = { id, title, body, status: 'idea', author: voter, createdAt: now };
    state.votes[id] = [voter]; // the author supports their own idea
    return { result: { idea: view(state, state.ideas[id], voter) }, changed: true };
  }

  if (op.type === 'vote') {
    const idea = state.ideas[op.id];
    if (!idea) return { result: { error: 'not_found' }, changed };
    if (idea.status === 'done') return { result: { error: 'closed' }, changed };
    const voters = state.votes[idea.id] || (state.votes[idea.id] = []);
    const at = voters.indexOf(voter);
    if (at >= 0) voters.splice(at, 1);
    else voters.push(voter);
    return { result: { idea: view(state, idea, voter) }, changed: true };
  }

  return { result: { error: 'bad_request' }, changed };
}

const MAX_BODY_BYTES = 4000;
const NO_STORE = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const ERROR_STATUS = { not_found: 404, closed: 409, duplicate: 409, too_many: 429, title_short: 400, bad_request: 400 };

function reply(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: NO_STORE });
}

/** A write must come from this very site (the Origin header names the host the request was sent to). */
function sameSite(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/**
 * GET  /roadmap/api/ideas            the ideas with their vote counts
 * POST /roadmap/api/ideas            { title, body }  a new idea (the author's vote included)
 * POST /roadmap/api/ideas/<id>/vote  adds or removes the caller's vote
 * The caller is the x-voter header. No sync secret: the page is public.
 */
export async function handleRoadmap(request, env) {
  if (!env.WORK_STORE) return reply({ error: 'unavailable' }, 503);
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/roadmap\/api/, '').replace(/\/+$/, '');
  const voter = request.headers.get('x-voter') || '';
  if (!validVoter(voter)) return reply({ error: 'bad_voter' }, 400);

  let op = null;
  if (route === '/ideas' && request.method === 'GET') op = { type: 'list' };
  else if (route === '/ideas' && request.method === 'POST') op = { type: 'add' };
  else if (/^\/ideas\/[A-Za-z0-9-]+\/vote$/.test(route) && request.method === 'POST') op = { type: 'vote', id: route.split('/')[2] };
  if (!op) return reply({ error: 'not_found' }, 404);

  if (request.method === 'POST') {
    if (!sameSite(request)) return reply({ error: 'bad_origin' }, 403);
    // The voter id is anonymous and free to mint, so the per-voter caps alone do not stop a flood from one address.
    if (rateLimited(request, 'roadmap-write', 30)) return tooMany();
    if (op.type === 'add') {
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return reply({ error: 'too_large' }, 413);
      let body = null;
      try {
        body = JSON.parse(text);
      } catch {
        return reply({ error: 'bad_request' }, 400);
      }
      op.title = body && body.title;
      op.body = body && body.body;
    }
  }
  op.voter = voter;
  const stub = env.WORK_STORE.get(env.WORK_STORE.idFromName('roadmap'));
  const result = await stub.roadmapApply(op);
  if (result.error) return reply(result, ERROR_STATUS[result.error] || 400);
  return reply(result);
}
