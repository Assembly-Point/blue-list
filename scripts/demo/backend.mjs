// Loaded before work-sdk.js on every /demo page: answers /demo/api/* from the tab's own data, sends a page
// opened before the demo was filled to the start page, and shows the way to a real account.
import { createDemoStore, demoFetch } from './store.mjs';

const PREFIX = '/demo/api/';
const memory = (window.top.__demoMemory = window.top.__demoMemory || {});

/** sessionStorage, or the top window's memory when storage is blocked or full. */
const storage = {
  getItem(key) {
    if (key in memory) return memory[key];
    try { return sessionStorage.getItem(key); } catch { return null; }
  },
  setItem(key, value) {
    try {
      sessionStorage.setItem(key, value);
      delete memory[key];
    } catch {
      memory[key] = value;
    }
  },
};
const store = createDemoStore(storage);
window.__demoStore = store;

const realFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const request = typeof input === 'string' || input instanceof URL ? null : input;
  const url = new URL(request ? request.url : input, window.location.href);
  if (url.origin !== window.location.origin || !url.pathname.startsWith(PREFIX)) return realFetch(input, init);
  return demoFetch(store, new Request(request || url.href, init), PREFIX);
};

if (!window.__DEMO_START__ && !store.isSeeded()) window.location.replace('/demo/');

/** One chip on the top page: this is a demo, and where to sign in. */
function chip() {
  if (window !== window.top || window.__DEMO_START__ || !document.body) return; // no body: an unseeded demo already left for its start page
  const style = document.createElement('style');
  style.textContent =
    '.demo-chip{position:fixed;left:10px;bottom:10px;z-index:2147482000;display:flex;gap:10px;align-items:center;white-space:nowrap;padding:6px 8px 6px 14px;border-radius:999px;background:#172b4d;color:#fff;font:500 13px var(--tp-font,Lexend,system-ui,sans-serif);box-shadow:0 4px 12px rgba(9,30,66,.3)}' +
    '.demo-chip a{color:#172b4d;background:#fff;border-radius:999px;padding:4px 10px;text-decoration:none}.demo-chip a:hover{background:#dbeafe}' +
    '@media (max-width:760px){.demo-chip{left:auto;right:56px;bottom:auto;top:calc(12px + env(safe-area-inset-top));padding:3px;background:transparent;box-shadow:none}.demo-chip span{display:none}.demo-chip a{background:#2563eb;color:#fff}}';
  const box = document.createElement('div');
  box.className = 'demo-chip';
  box.innerHTML = '<span>Démo</span><a href="/app/api/auth/google">Se connecter</a>';
  document.head.appendChild(style);
  document.body.appendChild(box);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', chip);
else chip();
