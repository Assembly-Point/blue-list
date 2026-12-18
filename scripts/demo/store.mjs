// The demo's "server", in the browser: the same /api calls the Worker answers for bluelist.io/app, over a
// board kept in this tab only (sessionStorage). Nothing is sent anywhere. Bundled into dist/demo/backend.js.
import { NativeBoard, starterState } from '../../workers/trello-sheet-sync/src/work/native.js';
import { jsonResponse, proxyTrello, rpc } from '../../workers/trello-sheet-sync/src/work/api.js';

export const DEMO_USER = { sub: 'demo', email: '', name: 'Vous' };
const KEY = 'bluelist-demo';
const HIDDEN = ['secret'];

/** A new demo: the starter lists without the welcome card (DemoBlueberry fills the board). */
function freshData() {
  const board = starterState(DEMO_USER);
  board.cards = [];
  return { board, buckets: {}, seeded: false };
}

/** Creation time of the n-th seeded card: the first is about six weeks old, the last about a day. */
export function demoCreatedAt(n, now = Date.now()) {
  const days = Math.max(1, 45 - n);
  return now - days * 86400000 - ((n * 37) % 20) * 3600000;
}

/** `storage` is read on every call, so the page and the modals it opens (iframes) always agree. */
export function createDemoStore(storage) {
  const save = (data) => storage.setItem(KEY, JSON.stringify(data));
  const load = () => {
    const text = storage.getItem(KEY);
    if (text) return JSON.parse(text);
    const data = freshData();
    save(data); // the list ids are random: the next read must get the same ones
    return data;
  };
  const board = () => new NativeBoard(load().board);

  const store = {
    isSeeded: () => load().seeded,
    markSeeded() {
      save({ ...load(), seeded: true });
    },
    getValue(bucket, key) {
      const v = (load().buckets[bucket] || {})[key];
      return v === undefined ? null : v;
    },
    getBucket: (bucket) => load().buckets[bucket] || {},
    getAllBuckets() {
      const out = { ...load().buckets };
      for (const name of HIDDEN) delete out[name];
      return out;
    },
    setValues(bucket, values) {
      const data = load();
      const held = data.buckets[bucket] || (data.buckets[bucket] = {});
      for (const [key, value] of Object.entries(values)) {
        if (value === null || value === undefined) delete held[key];
        else held[key] = value;
      }
      save(data);
    },
    boardMember: () => board().me(),
    boardSnapshot: () => board().snapshot(),
    boardRest(user, method, pathname, params) {
      const data = load();
      const native = new NativeBoard(data.board);
      // The seed makes every card in one go: date them over the last weeks so Statistics has a history to show.
      if (method === 'POST' && pathname === '/cards' && !data.seeded) params = { _createdAt: demoCreatedAt(native.state.cards.length), ...params };
      const out = native.rest(method, pathname, params);
      if (out.status < 400 && method !== 'GET') save({ ...data, board: native.state });
      return out;
    },
  };
  return store;
}

/** Answers one request under `prefix` (like '/demo/api/') the way the Worker does. */
export async function demoFetch(store, request, prefix) {
  const url = new URL(request.url);
  const route = url.pathname.slice(prefix.length);
  const env = { APP_NAME: 'app', APP_USER: DEMO_USER, TRELLO_BOARD_ID: 'bdemo', WORK_STORE: { idFromName: () => 'demo', get: () => store } };
  if (route === 'data') return jsonResponse({ buckets: store.getAllBuckets(), now: Date.now() });
  if (route === 'changes') return jsonResponse({ changes: [], now: Date.now() });
  if (route === 'me') return jsonResponse({ email: '', name: DEMO_USER.name });
  if (route === 'rpc') return jsonResponse(await rpc(env, request));
  if (route.startsWith('trello/')) return proxyTrello(env, request, url, `${prefix}trello`);
  return jsonResponse({ error: 'not found' }, 404);
}
