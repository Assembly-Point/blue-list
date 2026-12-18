/*
 * Role: the one search text of the app. The top search bar and every view's own filter box read and write it,
 * so what you type narrows the cards on every page, and a page you open next starts with the same filter
 * (kept in sessionStorage, so it lasts for the tab and not forever).
 *
 *   SearchScope.get() -> string
 *   SearchScope.set(text, source)      source: whoever typed (an input or a name), so it is not told its own change
 *   SearchScope.subscribe(fn(text, source)) -> unsubscribe
 *   SearchScope.bind(input, apply)     mirrors the shared text in `input`; `apply(text)` runs when another box changes it
 *   SearchScope.normalize(text)        lower case, no accents (shared by the cards filters)
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SearchScope = api;
})(typeof window !== 'undefined' ? window : globalThis, function (global) {
  'use strict';

  var KEY = 'trello-priority-powerup/search-scope';
  var value = null;
  var listeners = [];

  function read() {
    try { return (global.sessionStorage && global.sessionStorage.getItem(KEY)) || ''; } catch (e) { return ''; }
  }

  function get() {
    if (value === null) value = read();
    return value;
  }

  function set(text, source) {
    var next = String(text == null ? '' : text);
    if (next === get()) return;
    value = next;
    try {
      if (global.sessionStorage) {
        if (next) global.sessionStorage.setItem(KEY, next);
        else global.sessionStorage.removeItem(KEY);
      }
    } catch (e) { /* storage unavailable */ }
    listeners.slice().forEach(function (fn) {
      try { fn(next, source); } catch (e) { /* one broken view must not stop the others */ }
    });
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      var i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }

  /** Mirrors the shared text in `input` and keeps it in step. The listener drops itself once the input leaves the page. */
  function bind(input, apply) {
    if (!input) return function () {};
    var text = get();
    if (text && input.value !== text) input.value = text;
    function onInput() { set(input.value, input); }
    input.addEventListener('input', onInput);
    var seen = false;
    var born = Date.now();
    var off = subscribe(function (next, source) {
      if (input.isConnected) seen = true;
      // a view that rebuilds its toolbar leaves inputs that were never attached when a change came in: drop them after
      // a short grace, or every old input would re-run its view on each keystroke (the page froze)
      else if (seen || Date.now() - born > 1500) return off();
      if (source === input) return;
      if (input.value !== next) input.value = next;
      if (typeof apply === 'function') apply(next);
    });
    return function () {
      input.removeEventListener('input', onInput);
      off();
    };
  }

  function normalize(text) {
    var t = String(text == null ? '' : text).toLowerCase();
    return typeof t.normalize === 'function' ? t.normalize('NFD').replace(/[̀-ͯ]/g, '') : t;
  }

  return { get: get, set: set, subscribe: subscribe, bind: bind, normalize: normalize, KEY: KEY };
});
