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

  var MAX_BAR = 5;
  var STORE = 'bluelist.mobileNav.v1';

  /** The user's choices: { bar: [keys], hidden: [keys], order: [top-level keys] }; a missing field means the default. */
  function loadPrefs() {
    try { return JSON.parse(global.localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function savePrefs(p) {
    try { global.localStorage.setItem(STORE, JSON.stringify(p)); } catch (e) { /* private mode: the choice lasts until reload */ }
  }

  /** Tab, children and sections in groups of one top-level row each ("units"), reordered by `order`. */
  function arrange(tabs, order) {
    var units = [];
    tabs.forEach(function (t) {
      if (!t.depth && !t.sub || !units.length) units.push([]);
      units[units.length - 1].push(t);
    });
    var rank = function (u) { var i = (order || []).indexOf(u[0].key); return i < 0 ? 1e6 : i; };
    return units
      .map(function (u, i) { return { u: u, i: i }; })
      .sort(function (x, y) { return rank(x.u) - rank(y.u) || x.i - y.i; })
      .map(function (x) { return x.u; });
  }

  /**
   * Splits the tabs into the bar and the sheet (pure).
   * `tabs` is [{ key, label, icon, depth?, group?, sub?, parent? }] in strip order, children and sections right after
   * their parent (the side panel's tree); `active` is the open view's key; `prefs` the user's choices (optional).
   */
  function split(tabs, active, prefs) {
    prefs = prefs || {};
    var barKeys = (prefs.bar || PRIMARY).slice(0, MAX_BAR);
    var hidden = prefs.hidden || [];
    var bar = barKeys.map(function (k) {
      return tabs.filter(function (t) { return t.key === k && !t.sub && !t.group; })[0];
    }).filter(Boolean);
    var units = arrange(tabs, prefs.order);
    var more = [];
    units.forEach(function (u) {
      if (hidden.indexOf(u[0].key) >= 0) return;
      u.forEach(function (t) {
        if (t.sub) {
          // A section row follows its page: it is listed only when that page is itself in the sheet.
          if (barKeys.indexOf(t.parent) < 0 && hidden.indexOf(t.parent) < 0 && hidden.indexOf(t.parent + ':' + t.key) < 0) more.push(t);
        } else if (barKeys.indexOf(t.key) < 0 && hidden.indexOf(t.key) < 0) more.push(t);
      });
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
        depth: child ? (a.classList.contains('vt-grand') ? 2 : 1) : 0,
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
    // The label keeps this slot the same width and height as its neighbours (mobile-nav.css).
    b.appendChild(el('span', 'mn-label', 'Chercher'));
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
    var prefs = loadPrefs();
    var editing = false;
    var bar = el('nav', 'mn-bar');
    bar.setAttribute('aria-label', 'Navigation');
    var sheet = el('div', 'mn-sheet');
    sheet.hidden = true;
    var more = el('button', 'mn-item');
    more.type = 'button';
    more.setAttribute('aria-haspopup', 'dialog');
    var back = el('div', 'mn-back');
    var card = el('div', 'mn-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Plus');
    sheet.appendChild(back);
    sheet.appendChild(card);

    function closeSheet() {
      var hadFocus = !sheet.hidden && sheet.contains(doc.activeElement);
      sheet.hidden = true;
      if (hadFocus) more.focus({ preventScroll: true });
      editing = false;
      more.setAttribute('aria-expanded', 'false');
    }
    function open(t) {
      closeSheet();
      if (t.on || t.group) return; // a section's own click handler switches in place
      t.node.click(); // the strip's own handler: color mode, leaving state, card context
    }
    function change(fn) {
      prefs = loadPrefs(); // the side panel writes the same store
      fn(prefs);
      savePrefs(prefs);
      render();
      global.dispatchEvent(new CustomEvent('sidenav:change'));
    }
    function barKeys() { return (prefs.bar || PRIMARY).slice(0, MAX_BAR); }
    function topKeys() { return arrange(tabs, prefs.order).map(function (u) { return u[0].key; }); }
    function swap(list, key, dir) {
      var i = list.indexOf(key), j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return list;
      var c = list.slice(); c[i] = list[j]; c[j] = key; return c;
    }

    function iconBtn(name, label, on, off) {
      var b = el('button', 'mn-ic');
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.appendChild(icon(name));
      if (off) b.disabled = true; else b.addEventListener('click', on);
      return b;
    }

    /** Edit mode: pin pages to the bar, hide pages, move them up or down. */
    function renderEdit() {
      var keys = barKeys();
      var pinned = keys.map(function (k) { return tabs.filter(function (t) { return t.key === k && !t.sub && !t.group; })[0]; }).filter(Boolean);
      var hidden = prefs.hidden || [];
      function head(text) { card.appendChild(el('div', 'mn-edit-head', text)); }
      function row(t, opts) {
        var r = el('div', 'mn-row mn-edit' + (opts.dim ? ' is-dim' : '') + (t.depth && !opts.flat ? ' mn-depth-' + t.depth : '') + (t.group ? ' mn-group' : ''));
        r.appendChild(icon(t.icon));
        r.appendChild(el('span', 'mn-row-label', t.label));
        (opts.actions || []).forEach(function (a) { r.appendChild(a); });
        card.appendChild(r);
      }
      head('Barre du bas');
      pinned.forEach(function (t, i) {
        row(t, { flat: true, actions: [
          iconBtn('arrow-up', 'Monter', function () { change(function (p) { p.bar = swap(keys, t.key, -1); }); }, i === 0),
          iconBtn('arrow-down', 'Descendre', function () { change(function (p) { p.bar = swap(keys, t.key, 1); }); }, i === pinned.length - 1),
          iconBtn('x', 'Retirer de la barre', function () { change(function (p) { p.bar = keys.filter(function (k) { return k !== t.key; }); }); }),
        ] });
      });
      if (pinned.length >= MAX_BAR) card.appendChild(el('div', 'mn-edit-note', 'La barre est pleine (' + MAX_BAR + ').'));
      head('Pages');
      var order = topKeys();
      arrange(tabs, prefs.order).forEach(function (u) {
        var top = u[0].key;
        var gone = hidden.indexOf(top) >= 0;
        u.filter(function (t) { return !t.sub && keys.indexOf(t.key) < 0; }).forEach(function (t) {
          var isTop = t === u[0];
          var off = hidden.indexOf(t.key) >= 0 || (gone && !isTop);
          var acts = [];
          if (isTop) {
            acts.push(iconBtn('arrow-up', 'Monter', function () { change(function (p) { p.order = swap(order, top, -1).concat((p.order || []).filter(function (k) { return order.indexOf(k) < 0; })); }); }, order.indexOf(top) === 0));
            acts.push(iconBtn('arrow-down', 'Descendre', function () { change(function (p) { p.order = swap(order, top, 1).concat((p.order || []).filter(function (k) { return order.indexOf(k) < 0; })); }); }, order.indexOf(top) === order.length - 1));
          }
          if (!t.group) acts.push(iconBtn('pin', 'Épingler dans la barre', function () { change(function (p) { p.bar = keys.concat(t.key); }); }, pinned.length >= MAX_BAR));
          acts.push(iconBtn(off ? 'eye-off' : 'eye', off ? 'Afficher' : 'Masquer', function () {
            change(function (p) { var h = (p.hidden || []).filter(function (k) { return k !== t.key; }); if (!off) h.push(t.key); p.hidden = h; });
          }));
          row(t, { dim: off, actions: acts });
        });
      });
      var reset = el('button', 'mn-row mn-edit-reset');
      reset.type = 'button';
      reset.appendChild(icon('restore'));
      reset.appendChild(el('span', 'mn-row-label', 'Réinitialiser'));
      reset.addEventListener('click', function () {
        prefs = {};
        savePrefs(prefs);
        if (global.ViewTabs && global.ViewTabs.setHome) global.ViewTabs.setHome('');
        render();
        global.dispatchEvent(new CustomEvent('sidenav:change'));
      });
      card.appendChild(reset);
    }

    function renderSheet(parts) {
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
    }

    function render() {
      prefs = loadPrefs();
      var parts = split(tabs, active, prefs);
      var top = card.scrollTop;
      bar.textContent = '';
      card.textContent = '';
      card.appendChild(el('div', 'mn-grab'));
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
      more.className = 'mn-item' + (parts.moreActive ? ' is-on' : '');
      more.textContent = '';
      more.appendChild(icon('dots'));
      more.appendChild(el('span', 'mn-label', 'Plus'));
      if (editing) renderEdit(); else renderSheet(parts);
      var edit = el('button', 'mn-row mn-edit-toggle' + (editing ? ' is-on' : ''));
      edit.type = 'button';
      edit.appendChild(icon(editing ? 'check' : 'pencil'));
      edit.appendChild(el('span', 'mn-row-label', editing ? 'Terminé' : 'Modifier'));
      edit.addEventListener('click', function () { editing = !editing; render(); card.scrollTop = 0; });
      card.appendChild(edit);
      bar.appendChild(more);
      addSearch(bar);
      card.scrollTop = top;
    }

    back.addEventListener('click', closeSheet);
    more.addEventListener('click', function () {
      sheet.hidden = !sheet.hidden;
      if (sheet.hidden) editing = false;
      more.setAttribute('aria-expanded', String(!sheet.hidden));
      if (!sheet.hidden) {
        render();
        var first = sheet.querySelector('.mn-row');
        if (first) first.focus({ preventScroll: true });
      }
    });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
    render();
    doc.body.appendChild(sheet);

    // The open view's name leads the (now slim) top bar.
    if (active) {
      var cur = tabs.filter(function (t) { return t.on; })[0];
      var title = el('h1', 'mn-title');
      title.appendChild(icon(cur.icon));
      title.appendChild(el('span', '', cur.label));
      container.insertBefore(title, container.firstChild);
      doc.body.classList.add('has-mn-title');
    }
    doc.body.appendChild(bar);
    doc.body.classList.add('has-mobile-nav');
  }

  /** True when what is left of the screen says an on-screen keyboard covers the rest. Pure, for the tests. */
  function keyboardUp(tallest, visible, typing) {
    return !!typing && tallest - visible > 120;
  }

  /** Keeps `mn-kb` on <html> while the on-screen keyboard is open (the styles hide the bar then). */
  function watchKeyboard() {
    var doc = global.document;
    var vv = global.visualViewport;
    if (!vv) return;
    var width = 0;
    var tallest = 0;
    function typing() {
      var a = doc.activeElement;
      return !!a && (a.isContentEditable || a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(?:checkbox|radio|range|button|submit|color|file)$/.test(a.type)));
    }
    function check() {
      // Pinch zoom shrinks the visual viewport too: compare in page pixels.
      var visible = vv.height * (vv.scale || 1);
      if (global.innerWidth !== width) { width = global.innerWidth; tallest = 0; } // turned: start over
      tallest = Math.max(tallest, visible, global.innerHeight);
      doc.documentElement.classList.toggle('mn-kb', keyboardUp(tallest, visible, typing()));
    }
    vv.addEventListener('resize', check);
    doc.addEventListener('focusin', check);
    doc.addEventListener('focusout', function () { global.setTimeout(check, 0); });
    check();
  }

  function decorate(container, opts) {
    var doc = global.document;
    if (!container || !doc || !doc.body) return;
    // The task page and embedded documents have no view strip to replace.
    if ((opts && (opts.task || opts.fixed)) || doc.documentElement.classList.contains('is-embed')) return;
    build(container);
    watchKeyboard();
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

  return { split: split, arrange: arrange, PRIMARY: PRIMARY, MAX_BAR: MAX_BAR, decorate: decorate, keyboardUp: keyboardUp };
});
