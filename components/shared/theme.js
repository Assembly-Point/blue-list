/*
 * Role: the look of the app. Two independent choices, both saved in this browser:
 *   mode  : 'auto' (follows Trello) | 'light' | 'dark'
 *   style : one of THEMES (tokens live in themes.css, keyed on html[data-theme])
 * Loaded in <head> before the stylesheets so the page paints in the right look at once.
 *
 *   Theme.apply()            set data-theme (and data-color-mode when the mode is forced) on <html>
 *   Theme.mode() / setMode() 'auto' | 'light' | 'dark'
 *   Theme.style() / setStyle(id)
 *   Theme.resolveMode(trello) the mode to show, given the one Trello reports ('light' | 'dark' | null)
 *   Theme.THEMES              [{ id, label, swatch: { light: [bg, surface, accent], dark: [...] } }]
 */
(function (global) {
  'use strict';

  var STYLE_KEY = 'trello-priority-powerup/theme-style';
  var MODE_KEY = 'trello-priority-powerup/theme-mode';
  var COLOR_MODE_KEY = 'trello-priority-powerup/color-mode';
  var DEFAULT_STYLE = 'classique';

  var THEMES = [
    { id: 'classique', label: 'Classique', swatch: { light: ['#f1f2f4', '#ffffff', '#0c66e4'], dark: ['#1d2125', '#282e33', '#579dff'] } },
    { id: 'cristal', label: 'Cristal', swatch: { light: ['#f5f5f7', '#ffffff', '#0066d6'], dark: ['#000000', '#1c1c1e', '#0a84ff'] } },
    { id: 'fluide', label: 'Fluide', swatch: { light: ['#f3f3f3', '#fbfbfb', '#0f6cbd'], dark: ['#202020', '#2b2b2b', '#479ef5'] } },
    { id: 'tonal', label: 'Tonal', swatch: { light: ['#fef7ff', '#f3edf7', '#6750a4'], dark: ['#141218', '#211f26', '#d0bcff'] } },
    { id: 'sauge', label: 'Sauge', swatch: { light: ['#f4f6f1', '#ffffff', '#3f6b4f'], dark: ['#171c18', '#222922', '#8fc7a0'] } },
    { id: 'retro', label: 'Biseau rétro', swatch: { light: ['#c0c0c0', '#c0c0c0', '#000080'], dark: ['#1f1f1f', '#383838', '#8ab4ff'] } },
    { id: 'vitre', label: 'Vitre bleutée', swatch: { light: ['#cdd9e8', '#dfe8f3', '#1f55a8'], dark: ['#111a27', '#213044', '#6db0ff'] } },
    { id: 'ciel', label: 'Vitre ciel', swatch: { light: ['#d9e4f1', '#f4f7fb', '#1466bd'], dark: ['#14191f', '#252e39', '#5cadff'] } },
    { id: 'rayures', label: 'Rayures fines', swatch: { light: ['#c8c8c8', '#eeeeee', '#333399'], dark: ['#242424', '#3b3b3b', '#a9a9f5'] } },
    { id: 'studio', label: 'Studio doux', swatch: { light: ['#e9e9ee', '#ffffff', '#0a64d8'], dark: ['#1e1e22', '#323236', '#4da3ff'] } },
    { id: 'pop', label: 'Pop bonbon', swatch: { light: ['#f2f2f7', '#ffffff', '#0062cc'], dark: ['#000000', '#232326', '#409cff'] } },
  ];

  function read(key) {
    try {
      return global.localStorage ? global.localStorage.getItem(key) : null;
    } catch (e) {
      return null;
    }
  }

  function write(key, value) {
    try {
      if (global.localStorage) global.localStorage.setItem(key, value);
    } catch (e) {
      /* storage unavailable: the choice lasts until the page closes */
    }
  }

  function style() {
    var s = read(STYLE_KEY);
    for (var i = 0; i < THEMES.length; i += 1) if (THEMES[i].id === s) return s;
    return DEFAULT_STYLE;
  }

  /** Back to blue, once: a saved Sauge (green) is dropped. Picking it again afterwards sticks. */
  function resetGreenOnce() {
    if (read('tp-theme-blue-reset')) return;
    if (read(STYLE_KEY) === 'sauge') write(STYLE_KEY, DEFAULT_STYLE);
    write('tp-theme-blue-reset', '1');
  }

  function mode() {
    var m = read(MODE_KEY);
    return m === 'light' || m === 'dark' ? m : 'auto';
  }

  /** The mode to show: the forced one, else what Trello reports. */
  function resolveMode(trello) {
    var m = mode();
    if (m !== 'auto') return m;
    return trello === 'light' || trello === 'dark' ? trello : null;
  }

  /** Inline page background: only the classic dark look needs it (themes paint their own from CSS). */
  function rootBackground(effectiveMode) {
    return effectiveMode === 'dark' && style() === DEFAULT_STYLE ? '#1d2125' : '';
  }

  function apply() {
    var root = global.document && global.document.documentElement;
    if (!root) return;
    var s = style();
    if (s === DEFAULT_STYLE) root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', s);
    var forced = mode();
    var effective = forced !== 'auto' ? forced : root.getAttribute('data-color-mode');
    // Pages Trello does not drive (console, changelog...) follow the last mode seen, else the OS, so themes apply there too.
    if (!effective) {
      effective = read(COLOR_MODE_KEY) || (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      root.setAttribute('data-color-mode', effective);
    }
    if (forced !== 'auto') {
      root.setAttribute('data-color-mode', forced);
      write(COLOR_MODE_KEY, forced);
    }
    if (effective === 'light' || effective === 'dark') {
      root.style.colorScheme = effective;
      root.style.backgroundColor = rootBackground(effective);
    }
  }

  function setStyle(id) {
    write(STYLE_KEY, id);
    apply();
  }

  function setMode(m) {
    write(MODE_KEY, m === 'light' || m === 'dark' ? m : 'auto');
    // Back to auto: drop the remembered forced look so the next page does not paint it first.
    if (m !== 'light' && m !== 'dark') {
      try { if (global.localStorage) global.localStorage.removeItem(COLOR_MODE_KEY); } catch (e) { /* storage unavailable */ }
      var r = global.document && global.document.documentElement;
      if (r) { r.removeAttribute('data-color-mode'); r.style.backgroundColor = ''; }
    }
    apply();
  }

  global.Theme = {
    THEMES: THEMES,
    style: style,
    mode: mode,
    setStyle: setStyle,
    setMode: setMode,
    resolveMode: resolveMode,
    rootBackground: rootBackground,
    apply: apply,
  };

  // Views kept alive in other frames hear the change through storage, so one switch changes every one of them.
  if (global.addEventListener) {
    global.addEventListener('storage', function (e) {
      if (e.key && e.key !== MODE_KEY && e.key !== STYLE_KEY && e.key !== COLOR_MODE_KEY) return;
      if (e.key === MODE_KEY && mode() === 'auto' && global.document) global.document.documentElement.removeAttribute('data-color-mode');
      apply();
    });
  }

  resetGreenOnce();
  apply();
})(typeof window !== 'undefined' ? window : this);
