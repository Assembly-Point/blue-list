/*
 * Role: the Nouveautés list of the À propos page: a search box (kept in ?find=), one anchor per date (#2026-12-18)
 * and a "Nouveau" mark on the days added since the last visit (the newest day seen is kept in localStorage).
 * Exposes window.AboutChangelog; the pure helpers are tested.
 */
(function (global) {
  'use strict';

  var SEEN_KEY = 'bl-changelog-seen';

  function plain(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  /** Pure: the releases that mention every word of `query`, each cut down to its matching lines. */
  function filterReleases(releases, query) {
    var words = plain(query).split(/\s+/).filter(Boolean);
    if (!words.length) return releases || [];
    var out = [];
    (releases || []).forEach(function (r) {
      var keep = [];
      var times = [];
      (r.items || []).forEach(function (item, n) {
        var hay = plain(item + ' ' + r.date);
        if (words.every(function (w) { return hay.indexOf(w) >= 0; })) {
          keep.push(item);
          times.push(r.times && r.times[n]);
        }
      });
      if (keep.length) out.push({ date: r.date, items: keep, times: r.times ? times : undefined });
    });
    return out;
  }

  /** Pure: the dates newer than the last one seen; nothing is "new" on a first visit (no date seen yet). */
  function unseenDates(releases, seen) {
    if (!seen) return [];
    return (releases || []).map(function (r) { return r.date; }).filter(function (d) { return d > seen; });
  }

  function anchorId(date) { return 'd-' + date; }

  function readSeen() {
    try { return global.localStorage.getItem(SEEN_KEY) || ''; } catch (e) { return ''; }
  }
  function writeSeen(date) {
    try { global.localStorage.setItem(SEEN_KEY, date); } catch (e) { /* private mode: the mark just shows again */ }
  }

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  /** Draws the search box and the releases into `box`. `search` is the current query string of the page. */
  function render(box, info, search) {
    var releases = info.releases || [];
    var fresh = unseenDates(releases, readSeen());
    var params = new URLSearchParams(search || '');
    var field = h('input', { class: 'cs-search', type: 'search', placeholder: 'Chercher', 'aria-label': 'Chercher dans les nouveautés', value: params.get('find') || '' });
    var list = h('div', { class: 'ab-list' });
    box.appendChild(h('div', { class: 'cs-search-box ab-find' }, [h('i', { class: 'ti ti-search', 'aria-hidden': 'true' }), field]));
    box.appendChild(list);

    function paint() {
      list.textContent = '';
      var shown = filterReleases(releases, field.value);
      if (!shown.length) { list.appendChild(h('p', { class: 'ab-note', text: 'Aucune nouveauté ne correspond.' })); return; }
      shown.forEach(function (r) {
        var isNew = fresh.indexOf(r.date) >= 0;
        list.appendChild(h('div', { class: 'ab-release', id: anchorId(r.date) }, [
          h('div', { class: 'ab-date' }, [
            h('a', { class: 'ab-date-link', href: '#' + r.date, text: r.date }),
            isNew ? h('span', { class: 'ab-new', text: 'Nouveau' }) : null,
          ]),
          h('ul', { class: 'ab-items' }, (r.items || []).map(function (i, n) {
            var time = r.times && r.times[n];
            return h('li', {}, time ? [h('span', { class: 'ab-time', text: time }), i] : [i]);
          })),
        ]));
      });
    }

    field.addEventListener('input', function () {
      var q = new URLSearchParams(global.location.search);
      if (field.value.trim()) q.set('find', field.value.trim());
      else q.delete('find');
      var s = q.toString();
      global.history.replaceState(global.history.state, '', global.location.pathname + (s ? '?' + s : '') + global.location.hash);
      paint();
    });
    paint();
    // A link to one day opens on it.
    var hash = String(global.location.hash || '').slice(1);
    var target = hash && global.document.getElementById(anchorId(hash));
    if (target && target.scrollIntoView) target.scrollIntoView();
    if (releases[0]) writeSeen(releases[0].date);
  }

  global.AboutChangelog = { filterReleases: filterReleases, unseenDates: unseenDates, anchorId: anchorId, render: render };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.AboutChangelog;
})(typeof window !== 'undefined' ? window : globalThis);
