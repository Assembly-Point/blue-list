/*
 * Role: phone navigation. Under 761px the top tab strip gives way to a bottom bar (Dashboard, Tableau, Kanban,
 * Assistant, Plus, with search in the middle) and a "Plus" sheet with every other view, like Linear or ClickUp. It reads the tabs ViewTabs
 * already built (so a new view appears by itself) and clicks them, so navigation keeps its one code path.
 * Wraps ViewTabs.mount, so it loads after side-nav.js. Styles: mobile-nav.css. Exposes window.MobileNav.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MobileNav = api;
})(typeof window !== 'undefined' ? window : globalThis, function (global) {
  'use strict';

  /** The views kept one tap away; everything else goes under "Plus". */
  var PRIMARY = ['notes', 'dashboard', 'table', 'kanban', 'assistant'];
  /** Folding headers with no page of their own: shown as a heading above their children in the sheet. */
  var GROUPS = ['advanced'];

  /**
   * Splits the tabs into the bar and the sheet (pure).
   * `tabs` is [{ key, label, icon, depth?, group?, sub?, parent? }] in strip order, children and sections right after
   * their parent (the side panel's tree); `active` is the open view's key.
   */
  function split(tabs, active) {
    var bar = PRIMARY.map(function (k) {
      return tabs.filter(function (t) { return t.key === k && !t.sub; })[0];
    }).filter(Boolean);
    var more = tabs.filter(function (t) {
      // A section row follows its page: it is listed only when that page is itself in the sheet.
      if (t.sub) return PRIMARY.indexOf(t.parent) < 0;
      return PRIMARY.indexOf(t.key) < 0;
    });
    // A heading without children would be an empty title.
    more = more.filter(function (t, i) {
      return !t.group || (more[i + 1] && more[i + 1].depth > 0);
    });
    var inMore = more.some(function (t) { return t.key === active && !t.sub && !t.group; });
    return { bar: bar, more: more, moreActive: inMore };
  }

  function el(tag, cls, text) {
    var n = global.document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function icon(name) {
    return el('i', 'ti ti-' + name);
  }

  /** Reads the strip's tabs, children and sections in the side panel's order, with their depth. */
  function readTabs(container) {
    var out = [];
    var top = '';
    var mid = '';
    var nav = container.querySelector('.vt-tabs');
    Array.prototype.forEach.call(nav ? nav.children : [], function (a) {
      var i = a.querySelector('i.ti');
      var ic = i ? (i.className.match(/ti-([\w-]+)/) || [])[1] : '';
      var sec = a.getAttribute('data-section');
      var key = a.getAttribute('data-view');
      if (sec) {
        var deep = a.classList.contains('vt-sub--deep');
        var lab = a.querySelector('.vt-sub-label');
        out.push({ key: sec, sub: true, parent: deep ? mid : top, depth: deep ? 2 : (mid && mid !== top ? 2 : 1),
          label: (lab || a).textContent || a.getAttribute('aria-label') || '', icon: ic || 'circle', node: a,
          on: a.classList.contains('is-on') });
        return;
      }
      if (!key) return;
      var child = a.classList.contains('vt-child');
      var group = GROUPS.indexOf(key) >= 0;
      if (!child) { top = key; mid = key; } else mid = key;
      out.push({
        key: key,
        label: a.getAttribute('aria-label') || a.title || '',
        icon: ic || 'circle',
        node: a,
        on: a.classList.contains('is-on'),
        group: group,
        depth: child ? 1 : 0,
        parent: child ? top : '',
      });
    });
    return out;
  }

  /** Search sits in the middle of the bar: the page's own box (notes), else the global search. */
  function addSearch(bar) {
    if (!global.KeepPhone && !global.QuickFind && !global.CommandPalette) return;
    var b = el('button', 'mn-item mn-search');
    b.type = 'button';
    b.appendChild(icon('search'));
    b.setAttribute('aria-label', 'Chercher');
    b.addEventListener('click', function () {
      if (global.KeepPhone && global.KeepPhone.search) return global.KeepPhone.search();
      if (global.QuickFind && global.QuickFind.request) return global.QuickFind.request();
      if (global.CommandPalette) global.CommandPalette.open();
    });
    bar.insertBefore(b, bar.children[Math.ceil(bar.children.length / 2)] || null);
    global.document.body.classList.add('mn-has-search');
  }

  function build(container) {
    var doc = global.document;
    if (doc.querySelector('.mn-bar')) return;
    var tabs = readTabs(container);
    var active = (tabs.filter(function (t) { return t.on; })[0] || {}).key || '';
    var parts = split(tabs, active);
    if (!parts.bar.length) return;

    function open(t) {
      closeSheet();
      if (t.on || t.group) return; // a section's own click handler switches in place
      t.node.click(); // the strip's own handler: color mode, leaving state, card context
    }

    var bar = el('nav', 'mn-bar');
    bar.setAttribute('aria-label', 'Navigation');
    parts.bar.forEach(function (t) {
      var b = el('button', 'mn-item' + (t.on ? ' is-on' : ''));
      b.type = 'button';
      b.setAttribute('data-view', t.key);
      b.appendChild(icon(t.icon));
      b.appendChild(el('span', 'mn-label', t.label));
      if (t.on) b.setAttribute('aria-current', 'page');
      b.addEventListener('click', function () { open(t); });
      bar.appendChild(b);
    });

    var sheet = el('div', 'mn-sheet');
    sheet.hidden = true;
    var more = el('button', 'mn-item' + (parts.moreActive ? ' is-on' : ''));
    more.type = 'button';
    more.setAttribute('aria-haspopup', 'dialog');
    more.appendChild(icon('dots'));
    more.appendChild(el('span', 'mn-label', 'Plus'));

    function closeSheet() {
      sheet.hidden = true;
      more.setAttribute('aria-expanded', 'false');
    }
    if (parts.more.length) {
      var back = el('div', 'mn-back');
      back.addEventListener('click', closeSheet);
      var card = el('div', 'mn-card');
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', 'Plus');
      card.appendChild(el('div', 'mn-grab'));
      parts.more.forEach(function (t) {
        var row = el(t.group ? 'div' : 'button', 'mn-row' + (t.on ? ' is-on' : '') + (t.group ? ' mn-group' : ''));
        if (t.depth) row.classList.add('mn-depth-' + t.depth);
        row.appendChild(icon(t.icon));
        row.appendChild(el('span', 'mn-row-label', t.label));
        if (!t.group) {
          row.type = 'button';
          row.addEventListener('click', function () { open(t); });
        }
        card.appendChild(row);
      });
      sheet.appendChild(back);
      sheet.appendChild(card);
      more.addEventListener('click', function () {
        sheet.hidden = !sheet.hidden;
        more.setAttribute('aria-expanded', String(!sheet.hidden));
      });
      bar.appendChild(more);
      doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
      doc.body.appendChild(sheet);
    }

    // The open view's name leads the (now slim) top bar.
    if (active) {
      var cur = tabs.filter(function (t) { return t.on; })[0];
      var title = el('h1', 'mn-title');
      title.appendChild(icon(cur.icon));
      title.appendChild(el('span', '', cur.label));
      container.insertBefore(title, container.firstChild);
      doc.body.classList.add('has-mn-title');
    }

    addSearch(bar);
    doc.body.appendChild(bar);
    doc.body.classList.add('has-mobile-nav');
  }

  function decorate(container, opts) {
    var doc = global.document;
    if (!container || !doc || !doc.body) return;
    // The task page and embedded documents have no view strip to replace.
    if ((opts && (opts.task || opts.fixed)) || doc.documentElement.classList.contains('is-embed')) return;
    build(container);
  }

  var VT = global.ViewTabs;
  if (VT && VT.mount) {
    var mount = VT.mount;
    VT.mount = function (container, opts) {
      var nav = mount(container, opts);
      decorate(container, opts);
      return nav;
    };
  }

  return { split: split, PRIMARY: PRIMARY, decorate: decorate };
});
