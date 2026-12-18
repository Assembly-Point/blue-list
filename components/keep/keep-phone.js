/*
 * Role: the Google Keep phone layout of the notes page. Under 761px the search pill carries the list/grid switch,
 * the sort button and the account photo, and a round "+" button creates a note or a list. Styles: keep-phone.css.
 * Exposes window.KeepPhone.
 */
(function (global) {
  'use strict';

  var VIEW_KEY = 'keep.view';
  var QUERY = '(max-width: 760px)';

  function loadList() {
    try { return global.localStorage.getItem(VIEW_KEY) === 'list'; } catch (e) { return false; }
  }

  /**
   * `o` holds what keep-ui.js owns: root, pill, button(icon, label, onClick, cls), redraw(), openSort(anchor),
   * create(asList). Returns { isList() } for the column count.
   */
  function mount(o) {
    var doc = global.document;
    var phone = global.matchMedia(QUERY);
    var list = loadList();

    var viewBtn = o.button('layout-list', '', function () {
      list = !list;
      try { global.localStorage.setItem(VIEW_KEY, list ? 'list' : 'grid'); } catch (e) { /* private mode */ }
      drawView();
      o.redraw();
    }, 'k-phone k-view');
    function drawView() {
      viewBtn.firstChild.className = 'ti ti-' + (list ? 'layout-grid' : 'layout-list');
      viewBtn.title = list ? 'Afficher en grille' : 'Afficher en liste';
      viewBtn.setAttribute('aria-label', viewBtn.title);
    }
    drawView();
    o.pill.appendChild(viewBtn);

    var sortBtn = o.button('arrows-sort', 'Trier', function () { o.openSort(sortBtn); }, 'k-phone');
    o.pill.appendChild(sortBtn);

    var fab = o.button('plus', 'Nouvelle note', function () {
      var r = fab.getBoundingClientRect();
      if (!global.ContextMenu) return o.create(false);
      global.ContextMenu.show({ clientX: r.right, clientY: r.top - 96 }, [
        { id: 'new-list', label: 'Liste', icon: 'checkbox', action: function () { global.setTimeout(function () { o.create(true); }, 0); } },
        { id: 'new-note', label: 'Note', icon: 'notes', action: function () { global.setTimeout(function () { o.create(false); }, 0); } },
      ]);
    }, 'k-phone k-fab');
    o.root.appendChild(fab);

    /* Search is collapsed behind the bottom bar's icon; it takes the pill over while open. */
    var input = o.pill.querySelector('.k-search');
    var clearBtn = o.pill.querySelector('.k-clear');
    function closeSearch() {
      if (input.value) clearBtn.click();
      input.blur();
      o.root.classList.remove('is-searching');
    }
    o.pill.insertBefore(o.button('arrow-left', 'Fermer la recherche', closeSearch, 'k-phone k-search-close'), input);
    input.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !input.value) closeSearch(); });
    input.addEventListener('blur', function (e) {
      if (!input.value && !(e.relatedTarget && o.pill.contains(e.relatedTarget))) o.root.classList.remove('is-searching');
    });
    global.KeepPhone.search = function () {
      o.root.classList.add('is-searching');
      input.focus();
    };

    /* The account button (standalone app) sits in the tab strip, which is hidden here: it moves into the pill. */
    var home = null;
    function placeAccount() {
      var acct = doc.getElementById('wk-acct');
      if (!acct) return;
      if (phone.matches && acct.parentNode !== o.pill) {
        home = acct.parentNode;
        o.pill.appendChild(acct);
      } else if (!phone.matches && home && acct.parentNode === o.pill) {
        home.appendChild(acct);
      }
    }
    placeAccount();
    global.addEventListener('load', placeAccount);
    if (phone.addEventListener) phone.addEventListener('change', function () { placeAccount(); o.redraw(); });

    return { isList: function () { return list && phone.matches; } };
  }

  global.KeepPhone = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
