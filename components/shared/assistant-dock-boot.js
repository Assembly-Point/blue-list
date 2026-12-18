/*
 * Role: puts the assistant box at the bottom of the pages that are not one of the board views
 * (Settings, Statistics, Profile...). The views mount AssistantDock themselves; this file does it for
 * the rest. The scripts the box needs are the ones table.html lists (the single source of truth), minus
 * the view shell, so a new agent file added there reaches these pages with no second list to keep.
 *
 *   <script src="./components/shared/assistant-dock-boot.js"></script>   (last script of the page)
 */
(function (global) {
  'use strict';

  var doc = global.document;
  if (!doc || global.AssistantDockBoot) return;

  var SOURCE_PAGE = 'table.html';
  // Scripts of the source page that belong to the table view or its shell, never to the box.
  var SKIP = /(?:table-ui|table-menu|view-|side-nav|nav-tools|isolation|command-palette|quick-find|linear-|new-card|add-row|history-panel|context-menu|skeleton|timers|card-fields|mindmap|docs-|work-os|project-icon|icon-pick|card-merge|card-quick|task-focus|insert-gap|completion-ui|assistant-dock-boot|power-up\.min|theme\.js|button-icons|brand\.js|vvd-icons)/;
  var STYLE = /(?:agent|assistant-dock|planner)/;

  function bare(url) {
    return String(url || '').split('?')[0].split('#')[0];
  }

  function absolute(url) {
    try { return bare(new URL(url, doc.baseURI).href); } catch (e) { return bare(url); }
  }

  /** The files a tag stands for: itself, or the ones joined into it (scripts/bundle-site.js). */
  function filesOf(n, attr) {
    var joined = n.getAttribute('data-files');
    return joined ? joined.split(' ') : [n.getAttribute(attr)];
  }

  function present(kind) {
    var have = {};
    Array.prototype.forEach.call(doc.querySelectorAll(kind === 'js' ? 'script[src]' : 'link[rel="stylesheet"]'), function (n) {
      filesOf(n, kind === 'js' ? 'src' : 'href').forEach(function (u) { have[absolute(u)] = true; });
    });
    return have;
  }

  /** Adds the missing files in page order; a script with async=false runs in insertion order. */
  function inject(urls, kind) {
    var have = present(kind);
    return Promise.all(urls.filter(function (u) { return !have[absolute(u)]; }).map(function (u) {
      return new Promise(function (resolve) {
        var n = doc.createElement(kind === 'js' ? 'script' : 'link');
        if (kind === 'js') { n.src = u; n.async = false; } else { n.rel = 'stylesheet'; n.href = u; }
        n.onload = n.onerror = function () { resolve(); };
        doc.head.appendChild(n);
      });
    }));
  }

  function sourceFiles() {
    return fetch(SOURCE_PAGE).then(function (r) {
      if (!r.ok) throw new Error('assistant dock: ' + SOURCE_PAGE + ' ' + r.status);
      return r.text();
    }).then(function (html) {
      var parsed = new DOMParser().parseFromString(html, 'text/html');
      function list(sel, attr, keep) {
        return Array.prototype.reduce.call(parsed.querySelectorAll(sel), function (all, n) { return all.concat(filesOf(n, attr)); }, [])
          .filter(function (u) { return u && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(u) && keep(u); });
      }
      return {
        js: list('script[src]', 'src', function (u) { return !SKIP.test(bare(u)); }),
        css: list('link[rel="stylesheet"]', 'href', function (u) { return STYLE.test(bare(u)); })
      };
    });
  }

  function mountBox() {
    var PT = global.PriorityTrello;
    if (!global.AssistantDock || !PT || typeof PT.createIframeClient !== 'function') return null;
    var t = PT.createIframeClient();
    doc.body.classList.add('ad-dock-page');
    var box = global.AssistantDock.mount({ t: t });
    box.root.classList.add('ad-dock-fixed');
    return box;
  }

  /** The scripts the box needs, without mounting it (the Assistant chat sends files through them). */
  function load() {
    return sourceFiles().then(function (files) {
      return inject(files.js, 'js');
    });
  }

  function boot() {
    // Without the Trello SDK there is no board to talk about: leave the page as it is.
    if (!global.TrelloPowerUp) return Promise.resolve();
    if (global.AssistantDock && doc.querySelector('.ad-dock')) return Promise.resolve();
    return sourceFiles().then(function (files) {
      return inject(files.css, 'css').then(function () { return inject(files.js, 'js'); });
    }).then(mountBox);
  }

  global.AssistantDockBoot = { run: boot, load: load };
  // data-manual: the page has its own box and only wants load().
  if (doc.currentScript && doc.currentScript.hasAttribute('data-manual')) return;

  function start() {
    // Let the page paint first; the box is the least urgent thing on it.
    var go = function () {
      boot().catch(function (e) {
        if (global.console) console.warn('[assistant-dock] not mounted:', e && e.message);
      });
    };
    if (global.requestIdleCallback) global.requestIdleCallback(go, { timeout: 2500 });
    else global.setTimeout(go, 800);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof window !== 'undefined' ? window : this);
