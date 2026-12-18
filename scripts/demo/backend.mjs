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

/** One chip on the top page: this is a demo, and where to sign in. It sits left of the header icons of the shown view (measured, so it covers nothing) and hides while a menu or dialog is open. */
function chip() {
  if (window !== window.top || window.__DEMO_START__ || !document.body) return; // no body: an unseeded demo already left for its start page
  const style = document.createElement('style');
  style.textContent =
    '.demo-chip{position:fixed;right:56px;top:12px;z-index:2147482000;display:flex;gap:10px;align-items:center;white-space:nowrap;padding:3px 3px 3px 12px;border-radius:999px;background:#172b4d;color:#fff;font:500 13px var(--tp-font,Lexend,system-ui,sans-serif);box-shadow:0 2px 8px rgba(9,30,66,.25)}' +
    '.demo-chip.is-away{visibility:hidden}.demo-chip a{color:#172b4d;background:#fff;border-radius:999px;padding:4px 10px;text-decoration:none}.demo-chip a:hover{background:#dbeafe}' +
    '@media (max-width:760px){.demo-chip{padding:3px;background:transparent;box-shadow:none}.demo-chip span{display:none}.demo-chip a{background:#2563eb;color:#fff}}' +
    '@media (max-width:400px){.demo-chip a{width:28px;height:28px;padding:0;display:inline-flex;align-items:center;justify-content:center;font-size:0}.demo-chip a::before{content:"\\2192";font-size:16px;line-height:1}}';
  const box = document.createElement('div');
  box.className = 'demo-chip';
  box.innerHTML = '<span>Démo</span><a href="/app/api/auth/google" title="Se connecter" aria-label="Se connecter">Se connecter</a>';
  document.head.appendChild(style);
  document.body.appendChild(box);
  function place() {
    try {
      const frame = document.querySelector('iframe.vs-frame.is-on');
      const doc = frame ? frame.contentDocument : document;
      const seen = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && e.ownerDocument.defaultView.getComputedStyle(e).visibility !== 'hidden'; };
      const icons = doc ? Array.from(doc.querySelectorAll('.vt-utils > *, .vt-theme')).filter((e) => seen(e) && e.getBoundingClientRect().top < 90) : [];
      // A page with its own header (Notes): the controls in its right half, top 90px.
      if (!icons.length && doc) {
        Array.from(doc.querySelectorAll('button, a[href], [role=button]')).forEach((e) => {
          const b = e.getBoundingClientRect();
          if (seen(e) && b.top < 90 && b.left > window.innerWidth * 0.4 && e.closest('.demo-chip') === null) icons.push(e);
        });
      }
      if (icons.length) {
        const rs = icons.map((e) => e.getBoundingClientRect());
        const left = Math.min(...rs.map((r) => r.left));
        const top = Math.min(...rs.map((r) => r.top));
        const bottom = Math.max(...rs.map((r) => r.bottom));
        box.style.top = Math.round(top + (bottom - top - box.offsetHeight) / 2) + 'px';
        box.style.right = Math.round(window.innerWidth - left + (window.innerWidth < 400 ? 2 : 8)) + 'px';
      }
      const busy = doc && Array.from(doc.querySelectorAll('.qf-scrim, [role="menu"], [role="dialog"]')).some(seen);
      box.classList.toggle('is-away', !!busy);
    } catch (e) { /* the view is still loading */ }
  }
  setInterval(place, 300);
  window.addEventListener('resize', place);
  place();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', chip);
else chip();
