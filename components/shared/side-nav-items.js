/*
 * Role: the user's choices on the side panel's rows: mark one as home, drag to reorder, hide.
 * Order and hidden rows share the phone menu's store (mobile-nav.js), so both menus agree. Rows are moved in the
 * DOM, which the phone menu reads. Loads right after side-nav.js. Styles: side-nav.css. Exposes window.SideNavItems.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SideNavItems = api;
})(typeof window !== 'undefined' ? window : globalThis, function (global) {
  'use strict';

  var STORE = 'bluelist.mobileNav.v1';

  /** Stable ids: a view is its key; a section is "view:section" (section keys repeat, e.g. "assistant"). */
  function sortIds(ids, order) {
    var rank = function (id) { var i = (order || []).indexOf(id); return i < 0 ? 1e6 : i; };
    return ids
      .map(function (id, i) { return { id: id, i: i }; })
      .sort(function (a, b) { return rank(a.id) - rank(b.id) || a.i - b.i; })
      .map(function (x) { return x.id; });
  }

  /** `ids` with `id` moved just before or after `target`. */
  function moveId(ids, id, target, after) {
    if (id === target || ids.indexOf(id) < 0 || ids.indexOf(target) < 0) return ids.slice();
    var out = ids.filter(function (x) { return x !== id; });
    out.splice(out.indexOf(target) + (after ? 1 : 0), 0, id);
    return out;
  }

  /** The stored order with these siblings in their new order; other rows keep their place in the list. */
  function mergeOrder(order, siblings) {
    return (order || []).filter(function (x) { return siblings.indexOf(x) < 0; }).concat(siblings);
  }

  function load() {
    try { return JSON.parse(global.localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function save(p) {
    try { global.localStorage.setItem(STORE, JSON.stringify(p)); } catch (e) { /* private mode: lasts until reload */ }
  }

  /** The nav's flat rows as { el, id, parent }, parent '' for top-level rows. */
  function rows(nav) {
    var top = '';
    var mid = '';
    var out = [];
    Array.prototype.forEach.call(nav.children, function (el) {
      var key = el.getAttribute('data-view');
      var sec = el.getAttribute('data-section');
      if (sec) {
        var owner = el.classList.contains('vt-sub--deep') ? mid : top;
        out.push({ el: el, id: owner + ':' + sec, parent: owner });
      } else if (key) {
        var child = el.classList.contains('vt-child');
        if (!child) top = key;
        mid = key;
        out.push({ el: el, id: key, parent: child ? top : '' });
      }
    });
    return out;
  }

  /** Elements in the order asked: siblings sorted, each followed by its own rows. */
  function tree(list, order, parent) {
    var mine = list.filter(function (r) { return r.parent === parent; });
    var byId = {};
    mine.forEach(function (r) { byId[r.id] = r; });
    var out = [];
    var ids = sortIds(mine.map(function (r) { return r.id; }), order);
    // Settings always closes the list (pinned to the bottom of the panel, side-nav.css).
    ids.sort(function (a, b) { return (a === 'settings') - (b === 'settings'); });
    ids.forEach(function (id) {
      out.push(byId[id].el);
      out = out.concat(tree(list, order, id));
    });
    return out;
  }

  function decorate(container) {
    var doc = global.document;
    var nav = container && container.querySelector('.vt-tabs');
    var VT = global.ViewTabs;
    if (!nav || !VT || nav.getAttribute('data-items')) return;
    nav.setAttribute('data-items', '1');
    var showHidden = false;
    var dragged = null;
    var footer = doc.createElement('div');
    footer.className = 'sn-hidden';
    container.insertBefore(footer, nav.nextSibling);

    function act(name, label, run) {
      var b = doc.createElement('span');
      b.className = 'sn-act sn-act--' + name;
      b.setAttribute('role', 'button');
      b.tabIndex = 0;
      b.appendChild(doc.createElement('i'));
      var go = function (e) { e.preventDefault(); e.stopPropagation(); run(); };
      b.addEventListener('click', go);
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') go(e); });
      return b;
    }
    function paint(b, icon, label) {
      b.firstChild.className = 'ti ti-' + icon;
      b.title = label;
      b.setAttribute('aria-label', label);
    }

    // Rows glide to their new line when reordered, hidden or shown (they are moved, not rebuilt, so ids stay on the element).
    var GLIDE = { selector: ':scope > *', key: function (el) { return el.snId; } };
    function change(fn) {
      var flip = global.Flip ? global.Flip.capture(nav, GLIDE) : null;
      var p = load();
      fn(p);
      save(p);
      apply();
      if (flip) global.Flip.play(nav, GLIDE, flip);
    }
    function reorder(id, target, after) {
      var list = rows(nav);
      var me = list.filter(function (r) { return r.id === id; })[0];
      if (!me) return;
      var siblings = list.filter(function (r) { return r.parent === me.parent; }).map(function (r) { return r.id; });
      change(function (p) { p.order = mergeOrder(p.order, moveId(siblings, id, target, after)); });
    }

    function rowOf(el) {
      return rows(nav).filter(function (r) { return r.el === el; })[0];
    }

    /** The row's choices live in the "..." menu: the shared context menu, so it looks and behaves like every other menu. */
    function openMenu(el, anchor) {
      var CM = global.ContextMenu;
      var row = rowOf(el);
      if (!CM || !row) return;
      var id = row.id;
      var own = (load().hidden || []).indexOf(id) >= 0;
      var items = [];
      // A folding header (Avancé) has no page, so it cannot be the home.
      if (el.href) {
        var isHome = VT.home() === id;
        items.push({
          id: 'home',
          label: isHome ? 'Retirer l’accueil' : 'Définir comme accueil',
          icon: 'home',
          action: function () { VT.setHome(isHome ? '' : id); apply(); },
        });
      }
      items.push({
        id: 'hide',
        label: own ? 'Afficher' : 'Masquer',
        icon: own ? 'eye' : 'eye-off',
        action: function () {
          change(function (p) {
            var h = (p.hidden || []).filter(function (k) { return k !== id; });
            if (h.length === (p.hidden || []).length) h.push(id);
            p.hidden = h;
          });
        },
      });
      var rect = anchor.getBoundingClientRect();
      CM.show({ clientX: rect.left, clientY: rect.bottom }, items);
    }

    function wire(el) {
      if (el.snActs) return;
      var info = function () { return rowOf(el); };
      var box = doc.createElement('span');
      box.className = 'sn-acts';
      var more = box.appendChild(act('more', '', function () { openMenu(el, more); }));
      paint(more, 'dots', 'Plus d’options');
      el.appendChild(box);
      el.snActs = { more: more };

      el.draggable = true;
      el.addEventListener('dragstart', function (e) {
        dragged = info();
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', dragged.id);
      });
      el.addEventListener('dragend', function () { dragged = null; clearMarks(); });
      el.addEventListener('dragover', function (e) {
        var me = info();
        if (!dragged || dragged.el === el || me.parent !== dragged.parent) return;
        e.preventDefault();
        clearMarks();
        el.classList.add(isAfter(e, el) ? 'sn-drop-after' : 'sn-drop-before');
      });
      el.addEventListener('drop', function (e) {
        if (!dragged) return;
        e.preventDefault();
        var id = dragged.id;
        dragged = null;
        clearMarks();
        reorder(id, info().id, isAfter(e, el));
      });
      // Keyboard: Alt + up or down moves the row among its siblings.
      el.addEventListener('keydown', function (e) {
        if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        var me = info();
        var siblings = rows(nav).filter(function (r) { return r.parent === me.parent; });
        var i = siblings.map(function (r) { return r.id; }).indexOf(me.id);
        var other = siblings[i + (e.key === 'ArrowUp' ? -1 : 1)];
        if (!other) return;
        reorder(me.id, other.id, e.key === 'ArrowDown');
        el.focus();
      });
    }
    function isAfter(e, el) {
      var box = el.getBoundingClientRect();
      return e.clientY > box.top + box.height / 2;
    }
    function clearMarks() {
      Array.prototype.forEach.call(nav.children, function (el) { el.classList.remove('sn-drop-before', 'sn-drop-after'); });
    }

    function apply() {
      var prefs = load();
      var hidden = prefs.hidden || [];
      var homeId = VT.home();
      var list = rows(nav);
      var wanted = tree(list, prefs.order, '');
      // Move only what is out of place: every move wakes the observers.
      wanted.forEach(function (el, i) { if (nav.children[i] !== el) nav.insertBefore(el, nav.children[i] || null); });
      var gone = {};
      var count = 0;
      rows(nav).forEach(function (r) {
        wire(r.el);
        r.el.snId = r.id;
        var own = hidden.indexOf(r.id) >= 0;
        if (own) count += 1;
        gone[r.id] = own || !!gone[r.parent];
        r.el.classList.toggle('sn-is-hidden', gone[r.id] && !showHidden);
        r.el.classList.toggle('sn-is-dim', gone[r.id] && showHidden);
        r.el.classList.toggle('sn-is-home', r.id === homeId);
      });
      if (!count) showHidden = false;
      paintFooter(count, prefs);
      var href = VT.homeHref(global.location);
      Array.prototype.forEach.call(doc.querySelectorAll('.sn-logo, .sn-brand'), function (n) {
        (n.tagName === 'IMG' ? n.parentNode : n).href = href;
      });
    }

    function footerButton(icon, label, run) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'sn-hidden-btn';
      b.appendChild(doc.createElement('i')).className = 'ti ti-' + icon;
      b.appendChild(doc.createElement('span')).textContent = label;
      b.addEventListener('click', run);
      footer.appendChild(b);
    }
    function paintFooter(count, prefs) {
      footer.textContent = '';
      if (count) {
        footerButton(showHidden ? 'eye' : 'eye-off', 'Masqués (' + count + ')', function () { showHidden = !showHidden; apply(); });
      }
      if (showHidden && (prefs.order || []).length) {
        footerButton('restore', 'Ordre par défaut', function () { change(function (p) { delete p.order; }); });
      }
    }

    apply();
    // Rows added later (children added by another component) get the same treatment.
    if (global.MutationObserver) {
      new global.MutationObserver(function () {
        if (Array.prototype.some.call(nav.children, function (el) { return !el.snActs && (el.getAttribute('data-view') || el.getAttribute('data-section')); })) apply();
      }).observe(nav, { childList: true });
    }
    global.addEventListener('storage', function (e) {
      if (e.key === STORE || e.key === 'bluelist.home') apply();
    });
    // The phone menu edits the same choices.
    global.addEventListener('sidenav:change', apply);
  }

  var VT = global.ViewTabs;
  if (VT && VT.mount) {
    var mount = VT.mount;
    VT.mount = function (container, opts) {
      var nav = mount(container, opts);
      if (!(opts && (opts.task || opts.fixed))) decorate(container);
      return nav;
    };
  }

  return { sortIds: sortIds, moveId: moveId, mergeOrder: mergeOrder, decorate: decorate };
});
