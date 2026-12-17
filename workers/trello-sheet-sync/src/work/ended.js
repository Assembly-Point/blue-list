// Deleting an account (/app, Settings > Sécurité) must also end the sessions of its other devices. A session is a
// signed cookie the server keeps no list of, so the account's store remembers when it was deleted and anything
// signed before that is refused.

import { storeOf } from './api.js';
import { readSession } from './auth.js';

/** One store read a minute per account and isolate, not one per call: another isolate may lag by that much. */
const TTL_MS = 60 * 1000;
const cache = new WeakMap();

function cacheOf(env) {
  if (!cache.has(env.WORK_STORE)) cache.set(env.WORK_STORE, new Map());
  return cache.get(env.WORK_STORE);
}

export function forgetMarks(env, user) {
  cacheOf(env).delete(user.sub);
}

export async function erasedMarks(env, user, { fresh = false } = {}) {
  const hit = cacheOf(env).get(user.sub);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.marks;
  const marks = await storeOf({ ...env, APP_NAME: 'app', APP_USER: user }).erasedMarks();
  cacheOf(env).set(user.sub, { marks, at: Date.now() });
  return marks;
}

/** The signed-in user, or null when their account was deleted after they signed in. */
export async function liveSession(request, env, app) {
  const user = await readSession(request, env, app);
  if (!user || !app.open || !user.iat) return user; // the local development user carries no `iat`
  const { deletedAt } = await erasedMarks(env, user);
  return deletedAt && user.iat <= deletedAt ? null : user;
}
