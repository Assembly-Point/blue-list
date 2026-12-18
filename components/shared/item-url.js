/*
 * Role: the address follows what is opened. Each kind of item has one query parameter,
 * ?task=<slug>_<id> (also doc, note, entity, goal, chat, popup): the slug is for people, the id is what gets read back.
 * Views call set / clear (or a tracker) when they open and close, and restore() once their data is loaded.
 * Exposes window.ItemUrl. No Trello, no DOM.
 */
(function (global) {
  'use strict';

  var KINDS = ['task', 'doc', 'note', 'entity', 'goal', 'chat', 'popup'];
  var SLUG_MAX = 60;
  var restored = {};
  var listeners = [];

  function slug(name) {
    return String(name || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, SLUG_MAX)
      .replace(/^-+|-+$/g, '');
  }

  /** A slug never holds "_", so the id is everything after the first one. A bare id is accepted too. */
  function idOf(value) {
    var v = String(value || '');
    var i = v.indexOf('_');
    return i < 0 ? v : v.slice(i + 1);
  }

  function here() {
    var loc = global.location;
    if (!loc || !loc.href) return null;
    try { return new URL(loc.href); } catch (e) { return null; }
  }

  function read(kind) {
    var u = here();
    return u ? idOf(u.searchParams.get(kind)) : '';
  }

  function write(u) {
    if (!global.history || !global.history.replaceState) return;
    try { global.history.replaceState(global.history.state, '', u.href); } catch (e) { /* the address just stays */ }
  }

  /** fn(kind, id, name) on every open, even of the item the address already names (the focus bar follows it). */
  function listen(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  function set(kind, id, name) {
    if (id) listeners.forEach(function (fn) { try { fn(kind, String(id), name || ''); } catch (e) { /* a listener never breaks the address */ } });
    var u = here();
    if (!u || !id) return;
    var value = slug(name) + '_' + id;
    if (u.searchParams.get(kind) === value) return;
    u.searchParams.set(kind, value);
    write(u);
  }

  /** Removes the parameter; with an id, only when it still names that item (another panel may own it now). */
  function clear(kind, id) {
    var u = here();
    if (!u || !u.searchParams.has(kind)) return;
    if (id && idOf(u.searchParams.get(kind)) !== String(id)) return;
    u.searchParams.delete(kind);
    write(u);
  }

  /** For a view with one "selected item": call it on every repaint, it sets the new one and clears its previous one. */
  function tracker() {
    var prev = null;
    return function (kind, id, name) {
      if (prev && (!id || prev.kind !== kind || prev.id !== id)) clear(prev.kind, prev.id);
      if (id) set(kind, id, name);
      prev = id ? { kind: kind, id: id } : null;
    };
  }

  /**
   * Reopens what the address names, once per page. open(id) returns false when the item is not there yet:
   * the next load tries again.
   */
  function restore(kind, open) {
    if (restored[kind]) return;
    var id = read(kind);
    restored[kind] = true; // before open(): opening an item can call restore() again
    if (id && open(id) === false) restored[kind] = false;
  }

  /** A query string without any item: a link to another view must not reopen this one's. */
  function strip(search) {
    var sp = new URLSearchParams(search || '');
    KINDS.forEach(function (k) { sp.delete(k); });
    var q = sp.toString();
    return q ? '?' + q : '';
  }

  global.ItemUrl = { slug: slug, idOf: idOf, read: read, set: set, clear: clear, tracker: tracker, restore: restore, strip: strip, listen: listen };
})(typeof window !== 'undefined' ? window : globalThis);
