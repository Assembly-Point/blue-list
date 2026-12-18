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

  /* Option icon -> vvd-icons name (scripts/icons.map.json). */
  /* Option icon -> vvd-icons name (scripts/icons.map.json). */
  var LINES = {
    bolt: 'bolt',
    detail: 'align-left',
    smile: 'face-smile',
    clock: 'clock',
    list: 'list',
    check: 'circle-check',
    pause: 'pause',
    circle: 'circle',
    half: 'half',
    ban: 'ban',
    inbox: 'inbox',
    stack: 'stack-2',
    calendar: 'calendar',
    week: 'week',
    month: 'month',
    star: 'star',
    sun: 'sun',
    user: 'user',
    unlink: 'unlink',
    target: 'target',
    folder: 'folder',
    'folder-plus': 'folder-plus',
    gauge: 'gauge',
    pin: 'pin',
    search: 'search',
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

  /** Icon of a list picker option, from the list's name (Inbox, À faire, En cours, Terminé, Bloqué…). */
  function listIcon(text) {
    var match = global.StatutMatch && global.StatutMatch.matchListToCategory(text);
    return (match && STATUT[match.key]) || 'list';
  }

  /** Icon name for one option of a select described by { id, cls, label, text }; pure, exported for tests. */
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
    return info.label === 'Liste' ? listIcon(info.text) : 'list';
  }

  /** Full SVG markup for a flag or line icon; `color` paints the line icons (a data URI cannot inherit it). */
  function svg(name, color) {
    if (FLAGS[name]) return FLAGS[name];
    var vvd = global.VvdIcons;
    if (!vvd) return '';
    return vvd.svg(LINES[name] || LINES.list)
      .replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
      .split('currentColor').join(color || 'currentColor');
  }

  global.SelectIcons = { iconName: iconName, svg: svg };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.SelectIcons;
  if (typeof document === 'undefined') return;

  function optionIcon(select, option) {
    if (option.dataset.icon) return option.dataset.icon;
    return iconName({ id: select.id, cls: select.className, label: select.getAttribute('aria-label'), text: option.textContent }, option.value);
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
