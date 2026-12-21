/* Product branding — customize appName / tagline / icon paths here. */
(function (global) {
  'use strict';

  // Values of blue-list.config.json: change them there, then run `npm run configure`.
  // configure:start site (generated from blue-list.config.json by `npm run configure`)
  var SITE = {
    appName: 'Blue List',
    appAuthor: 'AldeRoberge',
    repository: 'Assembly-Point/blue-list',
    siteOrigin: 'https://bluelist.io',
    trelloAppKey: 'e449f4c01b03a2501072808abe5611ab',
  };
  // configure:end

  var DEFAULT_APP_NAME = SITE.appName;

  var Brand = {
    /** Display name shown in modals, badges, OAuth, and page titles. */
    appName: DEFAULT_APP_NAME,
    appAuthor: SITE.appAuthor,
    /** Where this copy of the app is served (share links, the API seen from other hosts). */
    siteOrigin: SITE.siteOrigin,
    repositoryUrl: 'https://github.com/' + SITE.repository,
    /** Public key of the Trello Power-Up ('' turns off the Trello REST features). */
    trelloAppKey: SITE.trelloAppKey,
    /** Short line under the name on the landing page. */
    tagline: 'Power-Up Trello',
    /** Relative paths from site root (Power-Up admin + landing). */
    iconSvg: './assets/icon.svg',
    iconPng: './assets/icon.png',
  };

  /* DevTools greeting, styled like Facebook's self-XSS warning. Top window only:
     inside Trello the console belongs to Trello and every iframe would repeat it. */
  function consoleBanner() {
    var nav = global.navigator;
    if (!global.document || global.top !== global || !global.console || !nav) return;
    var fr = !/^en\b/i.test(nav.language || 'fr');
    var text = 'font: 18px/1.45 system-ui, sans-serif';
    global.console.log(
      '%c🫐 Blue List',
      'font: 800 52px/1.3 system-ui, sans-serif; color: #4c7dff; -webkit-text-stroke: 1px #0b1f5c'
    );
    global.console.log(
      '%c' + (fr
        ? 'Cette console est destinée aux développeurs. Si quelqu’un vous a demandé d’y coller quelque chose, c’est une arnaque qui pourrait lui donner accès à vos cartes.'
        : 'This console is meant for developers. If someone told you to paste something here, it is a scam that could give them access to your cards.'),
      text
    );
    global.console.log(
      '%c' + (fr ? 'Curieux de voir comment c’est fait ? ' : 'Curious how it is built? ') +
        Brand.repositoryUrl,
      text
    );
  }
  consoleBanner();

  function withBuild(url) {
    var doc = typeof document !== 'undefined' ? document : null;
    var meta = doc && doc.querySelector && doc.querySelector('meta[name="cerveau-build"]');
    var v = meta && meta.getAttribute && meta.getAttribute('content');
    if (!v || !url || /^[a-z][a-z0-9+.-]*:/i.test(url) || /[?&]v=/.test(url)) return url;
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'v=' + encodeURIComponent(v);
  }

  // Files a page loads by itself (side-nav.js) get the deploy's version too: a new deploy shows at once.
  Brand.withBuild = withBuild;
  Brand.iconSvg = withBuild(Brand.iconSvg);
  Brand.iconPng = withBuild(Brand.iconPng);

  Brand.getAppName = function () {
    var name = typeof Brand.appName === 'string' ? Brand.appName.trim() : '';
    return name || DEFAULT_APP_NAME;
  };

  /** Page title: "App · Page" (middle dot, app name first); just the app name when there is no page. */
  Brand.pageTitle = function (pageName) {
    var page = typeof pageName === 'string' ? pageName.trim() : '';
    return page ? Brand.getAppName() + ' · ' + page : Brand.getAppName();
  };

  Brand.applyDocumentTitle = function (documentRef, pageName) {
    var doc = documentRef || (typeof document !== 'undefined' ? document : null);
    if (!doc) return Brand.pageTitle(pageName);
    doc.title = Brand.pageTitle(pageName);
    return doc.title;
  };

  Brand.applyLanding = function (documentRef) {
    var doc = documentRef || (typeof document !== 'undefined' ? document : null);
    if (!doc) return;
    var name = Brand.getAppName();
    var titleEl = doc.getElementById('brandTitle');
    if (titleEl) titleEl.textContent = name;
    var taglineEl = doc.getElementById('brandTagline');
    if (taglineEl) taglineEl.textContent = Brand.tagline || '';
    var logoEl = doc.getElementById('brandLogo');
    if (logoEl && Brand.iconPng) {
      logoEl.src = Brand.iconPng;
      logoEl.alt = name;
    }
    Brand.applyDocumentTitle(doc);
  };

  global.PriorityBrand = Brand;
})(typeof window !== 'undefined' ? window : this);
