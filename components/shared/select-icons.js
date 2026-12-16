/*
 * Role: every <select> shows an icon that says what its value means (a Québec flag for Français), both on the
 * closed field and in its list. The native select stays the source of truth (value, change events, labels);
 * its popup is replaced by LinearPick (linear-pick.js), which can draw icons. Icons are inline SVG so they
 * need no font. A select gets its set from its id / class below; an <option data-icon="name"> overrides it.
 */
(function (global) {
  'use strict';

  function flag(body) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 16" preserveAspectRatio="xMidYMid meet">' + body + '</svg>';
  }
  function rect(x, y, w, h, fill) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"/>';
  }
  function fleur(x, y) {
    return '<path fill="#fff" transform="translate(' + x + ' ' + y + ')" d="M2.5 0c1 1 1 2.200.3 3.2.8-.8 2-.6 2.2.3-.8-.2-1.4.3-1.7 1H1.7c-.3-.7-.9-1.2-1.7-1 .2-.9 1.400-1.100 2.200-.3C1.500 2.200 1.500 1 2.500 0zM1.700 4.8h1.600L2.500 6z"/>';
  }

  var FLAGS = {
    qc: flag(rect(0, 0, 24, 16, '#003da5') + rect(10, 0, 4, 16, '#fff') + rect(0, 6, 24, 4, '#fff') +
      fleur(2.5, 0) + fleur(16.5, 0) + fleur(2.5, 10) + fleur(16.5, 10)),
    gb: flag(rect(0, 0, 24, 16, '#012169') + '<path stroke="#fff" stroke-width="3.2" d="M0 0l24 16M24 0L0 16"/>' +
      '<path stroke="#c8102e" stroke-width="1.2" d="M0 0l24 16M24 0L0 16"/>' +
      rect(9.5, 0, 5, 16, '#fff') + rect(0, 5.5, 24, 5, '#fff') + rect(10.5, 0, 3, 16, '#c8102e') + rect(0, 6.5, 24, 3, '#c8102e')),
    fr: flag(rect(0, 0, 8, 16, '#0055a4') + rect(8, 0, 8, 16, '#fff') + rect(16, 0, 8, 16, '#ef4135')),
    be: flag(rect(0, 0, 8, 16, '#000') + rect(8, 0, 8, 16, '#fdda24') + rect(16, 0, 8, 16, '#ef3340')),
    ch: flag(rect(4, 0, 16, 16, '#da291c') + rect(10.5, 3, 3, 10, '#fff') + rect(7, 6.5, 10, 3, '#fff')),
    us: flag(rect(0, 0, 24, 16, '#fff') + [0, 4.6, 9.2, 13.8].map(function (y) { return rect(0, y, 24, 2.2, '#b22234'); }).join('') +
      rect(0, 0, 11, 9, '#3c3b6e')),
    ca: flag(rect(0, 0, 24, 16, '#fff') + rect(0, 0, 6, 16, '#d52b1e') + rect(18, 0, 6, 16, '#d52b1e') +
      '<path fill="#d52b1e" d="M12 3l1.1 2.200 1.200-.5-.5 3 1.600-1.500.3 1 1.500-.3-.8 2.300.7.6-2.700 2 .3 1.100-2.400-.4V14h-.6v-1.500l-2.400.4.3-1.100-2.700-2 .7-.6-.8-2.300 1.500.3.300-1L10.200 7.700l-.5-3 1.200.5z"/>'),
  };

  var LINES = {
    bolt: 'M13 3 5 13h6l-1 8 8-10h-6z',
    detail: 'M4 6h16M4 10h16M4 14h16M4 18h10',
    smile: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.500 10h.01M15.500 10h.01M8.500 14.500c2 2 5 2 7 0',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
    check: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12l3 3 5-6',
    pause: 'M9 5v14M15 5v14',
    circle: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    half: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 0 1 0 10z',
    ban: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM5.700 5.700l12.600 12.600',
    inbox: 'M4 5h16v14H4zM4 14h4l1.500 2.500h5L16 14h4',
    stack: 'm12 4 9 5-9 5-9-5zM3 14l9 5 9-5',
    calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
    week: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4M7 15h10',
    month: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01',
    star: 'm12 4 2.400 5 5.600.7-4 3.800 1 5.500-5-2.700-5 2.700 1-5.500-4-3.800 5.600-.7z',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19',
    user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5 20c0-4 3-6 7-6s7 2 7 6',
    unlink: 'M10 14l4-4M8 11l-2 2a3.500 3.500 0 0 0 5 5l2-2M16 13l2-2a3.500 3.500 0 0 0-5-5l-2 2M4 4l16 16',
    target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    folder: 'M4 6a1 1 0 0 1 1-1h5l2 3h7a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z',
    'folder-plus': 'M4 6a1 1 0 0 1 1-1h5l2 3h7a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM12 11v5M9.500 13.500h5',
    gauge: 'M4 18a9 9 0 1 1 16 0M12 15l4-5',
    pin: 'M12 21s-6-5.500-6-11a6 6 0 0 1 12 0c0 5.500-6 11-6 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    search: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM20 20l-5.500-5.500',
  };

  var BY_VALUE = {
    settingsLanguage: { fr: 'qc', en: 'gb' },
    langSelect: { fr: 'qc', en: 'gb' },
    settingsDialect: { qc: 'qc', fr: 'fr', be: 'be', ch: 'ch', us: 'us', uk: 'gb', ca: 'ca' },
    profileTone: { concise: 'bolt', detailed: 'detail', friendly: 'smile' },
    completionFilter: { all: 'list', active: 'half', done: 'check' },
    recurring: { '': 'ban', daily: 'sun', weekly: 'week', monthly: 'month', yearly: 'star' },
  };
  var STATUT = { '': 'ban', unstarted: 'circle', triage: 'inbox', backlog: 'stack', todo: 'circle', ready: 'circle', doing: 'half', progress: 'half',
    in_progress: 'half', started: 'half', blocked: 'pause', waiting: 'clock', review: 'search', completed: 'check', done: 'check', canceled: 'ban', cancelled: 'ban' };

  /** Icon name for one option of a select described by { id, cls, label }; pure, exported for tests. */
  function iconName(info, value) {
    var v = String(value == null ? '' : value);
    var cls = ' ' + (info.cls || '') + ' ';
    var key = cls.indexOf(' due-date-recurring-select ') !== -1 ? 'recurring' : info.id;
    if (BY_VALUE[key]) return BY_VALUE[key][v] || 'list';
    if (cls.indexOf(' tp-statut-map-select ') !== -1) return STATUT[v] || 'circle';
    if (info.id === 'statutBlockedList') return v ? 'pause' : 'ban';
    if (info.id === 'statutCompletedList') return v ? 'check' : 'ban';
    if (info.id === 'capacityPerDay') return 'clock';
    if (cls.indexOf(' info-members-create-link ') !== -1) return v ? 'user' : 'unlink';
    if (cls.indexOf(' axis-factor-select ') !== -1) return 'gauge';
    if (info.label === 'Projet') return v ? 'folder' : 'folder-plus';
    if (info.label === 'Objectif parent') return 'target';
    return 'list';
  }

  /** Full SVG markup for a flag or line icon; `color` paints the line icons (a data URI cannot inherit it). */
  function svg(name, color) {
    if (FLAGS[name]) return FLAGS[name];
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + (color || 'currentColor') +
      '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + (LINES[name] || LINES.list) + '"/></svg>';
  }

  global.SelectIcons = { iconName: iconName, svg: svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.SelectIcons;
  if (typeof document === 'undefined') return;

  function optionIcon(select, option) {
    if (option.dataset.icon) return option.dataset.icon;
    return iconName({ id: select.id, cls: select.className, label: select.getAttribute('aria-label') }, option.value);
  }

  function paint(select) {
    var option = select.options[select.selectedIndex];
    if (!option || !select.isConnected) return;
    var color = option.style.color || global.getComputedStyle(select).color;
    var image = 'url("data:image/svg+xml,' + encodeURIComponent(svg(optionIcon(select, option), color)) + '")';
    var s = select.style;
    s.backgroundImage = image;
    s.backgroundRepeat = 'no-repeat';
    s.backgroundPosition = '8px center';
    s.backgroundSize = '18px 16px';
    s.paddingLeft = '34px';
  }

  function openList(select) {
    if (!global.LinearPick || select.disabled || !select.options.length) return false;
    var items = Array.prototype.map.call(select.options, function (o, i) {
      // The statut lists prefix a coloured bullet; the icon takes its colour, so the bullet is dropped.
      return { id: String(i), label: o.textContent.replace(/^●\s*/, ''), color: o.style.color, svg: svg(optionIcon(select, o), o.style.color) };
    });
    global.LinearPick.open({
      anchor: select,
      items: items,
      current: String(select.selectedIndex),
      search: items.length > 7,
      onPick: function (item) {
        var changed = select.selectedIndex !== Number(item.id);
        select.selectedIndex = Number(item.id);
        paint(select);
        select.focus();
        if (!changed) return;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      },
    });
    return true;
  }

  function enhance(select) {
    if (select.multiple || select.size > 1) return;
    if (!select.dataset.iconPick) {
      select.dataset.iconPick = '1';
      // Setting .value from code fires no event: repaint from the setters.
      ['value', 'selectedIndex'].forEach(function (prop) {
        var native = Object.getOwnPropertyDescriptor(global.HTMLSelectElement.prototype, prop);
        Object.defineProperty(select, prop, {
          configurable: true,
          get: function () { return native.get.call(select); },
          set: function (v) { native.set.call(select, v); paint(select); },
        });
      });
      select.addEventListener('change', function () { paint(select); });
      select.addEventListener('mousedown', function (e) {
        if (e.button === 0 && openList(select)) { e.preventDefault(); select.focus(); }
      });
      var startY = 0;
      select.addEventListener('touchstart', function (e) { startY = e.touches[0].clientY; }, { passive: true });
      select.addEventListener('touchend', function (e) {
        if (Math.abs(e.changedTouches[0].clientY - startY) < 8 && openList(select)) e.preventDefault();
      });
      select.addEventListener('keydown', function (e) {
        if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].indexOf(e.key) !== -1 && openList(select)) {
          e.preventDefault();
          e.stopPropagation();
        }
      });
    }
    paint(select);
  }

  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.tagName === 'SELECT') enhance(node);
    else Array.prototype.forEach.call(node.getElementsByTagName('select'), enhance);
  }

  function start() {
    scan(document.body);
    new MutationObserver(function (records) {
      records.forEach(function (r) {
        var owner = r.target.closest && r.target.closest('select');
        if (owner) enhance(owner);
        else Array.prototype.forEach.call(r.addedNodes, scan);
      });
    }).observe(document.body, { childList: true, subtree: true });
    // Theme changes recolour the line icons.
    new MutationObserver(function () { scan(document.body); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-color-mode'] });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof window !== 'undefined' ? window : globalThis);
