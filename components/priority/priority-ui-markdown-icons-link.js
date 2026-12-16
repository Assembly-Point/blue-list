/**
 * priority-ui: part 2 of 12 (markdown).
 * Names are shared with the other parts through window.PriorityUIParts (see priority-ui.parts.json for the load order).
 */

/**
 * priority-ui-markdown-icons: part 1 of 2 (link).
 * Names are shared with the other parts through window.PriorityUIParts (see priority-ui-markdown-icons.parts.json for the load order).
 */
(function (global) {
  'use strict';

  var S = (global.PriorityUIParts = global.PriorityUIParts || {});

  // from earlier parts (values)
  var DEFAULT_COLOR_SCHEME_KEY = S.DEFAULT_COLOR_SCHEME_KEY;

  // from other parts (functions, resolved at call time)
  function isCustomTaskTypeId() { return S.isCustomTaskTypeId.apply(this, arguments); }
  function priorityRelativeLuminance() { return S.priorityRelativeLuminance.apply(this, arguments); }
  function taskTypeIconKey() { return S.taskTypeIconKey.apply(this, arguments); }

var S = (global.PriorityUIParts = global.PriorityUIParts || {});
  var DEFAULT_COLOR_SCHEME_KEY = S.DEFAULT_COLOR_SCHEME_KEY;
  function isCustomTaskTypeId() { return S.isCustomTaskTypeId.apply(this, arguments); }
  function priorityRelativeLuminance() { return S.priorityRelativeLuminance.apply(this, arguments); }
  function taskTypeIconKey() { return S.taskTypeIconKey.apply(this, arguments); }

  // Tier indices — keep in sync with TIER_DEFS order (Critique → Optionnelle).
  var TIER_I = {
    CRITIQUE: 0,
    URGENTE: 1,
    PRIORITAIRE: 2,
    IMPORTANTE: 3,
    FLEXIBLE: 4,
    SECONDAIRE: 5,
    OPTIONNELLE: 6
  };
  var TIER_I_MAX = TIER_I.OPTIONNELLE;
  // Tiers 0..FLEXIBLE use scheme badge colors; Secondaire/Optionnelle stay muted.
  var TIER_I_SCHEME_MAPPED_MAX = TIER_I.FLEXIBLE;
  var TRELLO_BADGE_COLOR_MUTED = 'light-gray';
  var TRELLO_BADGE_COLOR_COMPLETE = 'green';

  // ── 2. Labels, keywords, tiers & heat presets ───────────────────────────

  var LABELS = {
    time: {
      icon: ['time-0', 'time-1', 'time-2', 'time-3', 'time-4'],
      short: ['Aucune pression', 'Flexible', 'Modérée', 'Élevée', 'Critique'],
      detail: [
        'Aucune contrainte ni dépendance critique. Repousser n\'entraîne ni blocage ni impact notable sur l\'équipe.',
        'Peut être repoussée sans conséquence. Peu de pression, le planning de l\'équipe n\'est pas affecté.',
        'Priorité modérée dans le backlog. Les dépendances commencent à peser sur le planning.',
        'Pression forte : action requise pour éviter un blocage visible dans la chaîne de travail.',
        'Bloque le travail en cours ou crée des dépendances critiques. La pression est maximale.'
      ],
      popup: {
        subtitle: 'Quelle pression pèse sur cette tâche?',
        intro: 'La pression relative mesure combien une tâche pèse sur le planning : blocages provoqués, dépendances en jeu et risque si elle glisse.',
        guidance: 'Regardez ce qui bloque si la tâche n\'est pas faite et les conséquences concrètes d\'un report.'
      }
    },
    blocking: {
      icon: ['block-0', 'block-1', 'block-2', 'block-3'],
      short: ['Rien', 'Blocage léger', 'Bloque une tâche', 'Bloque l\'équipe'],
      detail: [
        'Rien ne dépend de cette tâche. Aucune dépendance directe et le travail de l\'équipe avance sans ralentissement.',
        'Un collègue est ralenti, mais peut contourner. Le blocage est léger et les dépendances restent contournables.',
        'Bloque une tâche ou un collègue. Une dépendance directe empêche l\'avancement d\'un travail en cours.',
        'Bloque le travail de l\'équipe ou une livraison. Les dépendances sont multiples et l\'avancement global ralentit.'
      ],
      popup: {
        subtitle: 'Est-ce que quelque chose cesse de fonctionner si ce n\'est pas fait?',
        intro: 'Le blocage mesure dans quelle mesure le travail de l\'équipe ralentit ou s\'arrête tant que la tâche n\'est pas faite. Les dépendances directes, les collègues bloqués et les livraisons retenues.',
        guidance: 'Demandez-vous qui est bloqué, quelles tâches en dépendent et si l\'équipe peut avancer autrement sans elle.'
      }
    },
    impact: {
      icon: [
        'impact-0', 'impact-0', 'impact-1', 'impact-1', 'impact-2',
        'impact-2', 'impact-3', 'impact-3', 'impact-4', 'impact-4', 'impact-4'
      ],
      short: [
        'Nul', 'Minimal', 'Faible', 'L\u00e9ger', 'Mod\u00e9r\u00e9',
        'Notable', '\u00c9lev\u00e9', 'Fort', 'Tr\u00e8s fort', 'Majeur', 'Critique'
      ],
      detail: [
        'Aucun enjeu perceptible.',
        'Enjeu minime, effet tr\u00e8s local.',
        'Faible valeur relative.',
        'L\u00e9ger gain ou am\u00e9lioration.',
        'Enjeu mod\u00e9r\u00e9 pour l\'\u00e9quipe ou le projet.',
        'Valeur claire, m\u00e9rite une place dans le backlog.',
        'Enjeu \u00e9lev\u00e9 : effet notable sur les objectifs.',
        'Fort levier de valeur.',
        'Tr\u00e8s fort impact sur le r\u00e9sultat attendu.',
        'Enjeu majeur pour l\'organisation.',
        'Impact critique : cons\u00e9quences majeures si ignor\u00e9.'
      ],
      popup: {
        subtitle: 'Combien cette t\u00e2che compte-t-elle\u00a0?',
        intro: 'L\'impact mesure \u00e0 quel point la t\u00e2che compte\u00a0: valeur, port\u00e9e et levier. Vous pouvez le r\u00e9gler directement ou le d\u00e9duire des facteurs \u00ab\u00a0Nous permet de\u2026\u00a0\u00bb.',
        guidance: 'Pensez \u00e0 la valeur livr\u00e9e, pas seulement \u00e0 qui est touch\u00e9.'
      },
      affirmations: [
        'Nul. Aucun enjeu perceptible.',
        'Minimal. Effet tr\u00e8s local.',
        'Faible. Peu de valeur relative.',
        'L\u00e9ger. Petit gain.',
        'Mod\u00e9r\u00e9. Enjeu moyen.',
        'Notable. Valeur claire.',
        '\u00c9lev\u00e9. Effet notable sur les objectifs.',
        'Fort. Fort levier de valeur.',
        'Tr\u00e8s fort. Gros effet sur le r\u00e9sultat.',
        'Majeur. Enjeu organisationnel.',
        'Critique. Cons\u00e9quences majeures si ignor\u00e9.'
      ]
    },
    ease: {
      icon: [
        'ease-1', 'ease-1', 'ease-2', 'ease-2', 'ease-3',
        'ease-3', 'ease-4', 'ease-4', 'ease-5', 'ease-5', 'ease-5'
      ],
      short: [
        'Tr\u00e8s difficile', 'Tr\u00e8s difficile', 'Difficile', 'Difficile', 'Assez difficile',
        'Moyen', 'Assez facile', 'Facile', 'Facile', 'Tr\u00e8s facile', 'Super facile'
      ],
      detail: [
        'Projet lourd, coordination intense, risque \u00e9lev\u00e9.',
        'Tr\u00e8s exigeant en ressources et attention.',
        'Effort cons\u00e9quent, plusieurs d\u00e9pendances.',
        'Difficile, co\u00fbt et friction notables.',
        'Assez difficile, demande de la rigueur.',
        'Complexit\u00e9 ma\u00eetris\u00e9e, ex\u00e9cution standard.',
        'Assez facile, friction limit\u00e9e.',
        'Facile, rapide \u00e0 r\u00e9aliser.',
        'Peu de friction, bonne confiance.',
        'Tr\u00e8s facile, quasi sans obstacle.',
        'Super facile. Quasi sans effort.'
      ],
      popup: {
        subtitle: '\u00c0 quel point est-il facile de faire cette t\u00e2che\u00a0?',
        intro: 'La facilit\u00e9 refl\u00e8te le co\u00fbt d\'ex\u00e9cution (temps, gens, argent, charge mentale). R\u00e9glez le curseur ou d\u00e9duisez-le via \u00ab\u00a0Ce que \u00e7a co\u00fbte\u2026\u00a0\u00bb.',
        guidance: 'Estimez le co\u00fbt global\u00a0: plus c\'est co\u00fbteux, plus la facilit\u00e9 est basse.'
      },
      affirmations: [
        'Tr\u00e8s difficile. Projet lourd, risque important.',
        'Tr\u00e8s difficile. Ressources et attention maximales.',
        'Difficile. Effort cons\u00e9quent.',
        'Difficile. Friction et co\u00fbt notables.',
        'Assez difficile. Demande de la rigueur.',
        'Moyen. Complexit\u00e9 ma\u00eetris\u00e9e.',
        'Assez facile. Friction limit\u00e9e.',
        'Facile. Rapide \u00e0 faire.',
        'Facile. Peu de friction.',
        'Tr\u00e8s facile. Quasi sans obstacle.',
        'Super facile. Tr\u00e8s peu d\'effort.'
      ]
    },
    empressement: {
      icon: ['urgency-0', 'urgency-1', 'urgency-2', 'urgency-3', 'urgency-4'],
      short: ['Aucun', 'Bient\u00f4t', 'Assez vite', 'Vite', 'Au plus vite'],
      detail: [
        'Aucun empressement particulier. La t\u00e2che peut attendre sans frustration.',
        'On aimerait s\'en d\u00e9barrasser bient\u00f4t, sans date impos\u00e9e.',
        'Envie claire de avancer assez vite.',
        'Forte volont\u00e9 de cl\u00f4turer rapidement.',
        'Priorit\u00e9 personnelle maximale\u00a0: au plus vite.'
      ],
      popup: {
        subtitle: 'Quelle est votre envie de terminer cette t\u00e2che\u00a0?',
        intro: 'L\'empressement est l\'\u00e9lan \u00e0 terminer, ind\u00e9pendant de toute date. C\'est le r\u00e9sidu honn\u00eate de l\'ancienne Urgence apr\u00e8s s\u00e9paration de l\'Impact et de l\'\u00c9ch\u00e9ance.',
        guidance: 'Ignorez la date limite\u00a0: parlez seulement de votre envie de voir la t\u00e2che disparaitre.'
      },
      affirmations: [
        'Aucun. Pas d\'\u00e9lan particulier.',
        'Bient\u00f4t. On aimerait s\'en d\u00e9barrasser.',
        'Assez vite. Envie claire d\'avancer.',
        'Vite. Forte volont\u00e9 de cl\u00f4turer.',
        'Au plus vite. \u00c9lan maximal, d\u00e9lib\u00e9r\u00e9.'
      ]
    },
    // Legacy labels kept for help/history readers; Urgence is no longer an input.
    urgency: {
      icon: ['urgency-0', 'urgency-1', 'urgency-2', 'urgency-3', 'urgency-4'],
      short: ['Aucune', 'Faible', 'Modérée', 'Élevée', 'Critique'],
      detail: [
        'Aucune pression ni dépendance critique. Repousser n\'entraîne ni blocage ni impact notable.',
        'Pression légère, peu de dépendances. Rien ne bloque pour l\'instant.',
        'Pression montante ou quelques tâches en dépendent. Les dépendances commencent à se faire sentir.',
        'Pression forte ou blocage notable. L\'équipe ralentit ; le risque de repousser devient significatif.',
        'Priorité absolue. Bloque l\'ensemble du travail ; forte pression, dépendances multiples.'
      ],
      popup: {
        subtitle: 'À quel point est-ce urgent de faire cette tâche?',
        intro: 'L\'urgence n\'est plus un curseur d\'entr\u00e9e\u00a0: elle \u00e9merge de l\'Impact, de l\'\u00c9ch\u00e9ance et de l\'Empressement.',
        guidance: 'Utilisez Empressement et \u00c9ch\u00e9ance \u00e0 la place.'
      },
      affirmations: [
        'Aucune pression. Rien ne bloque, aucune dépendance critique.',
        'Pression légère. Peu de dépendances, rien ne bloque.',
        'Pression modérée. Quelques tâches en dépendent.',
        'Pression forte ou blocage notable. L\'équipe ralentit si on reporte.',
        'Critique. Bloque tout le travail de l\'équipe ou une livraison clé.'
      ]
    }
  };

  // ── 3. Icon registry (property level SVG) ─────────────────────────────

  // ── 3. Icon registry: keys -> vvd-icons names (scripts/icons.map.json) ──

  /** vvd-icons <svg>, '' when the name is unknown or the script is not loaded. */
  function vvdSvg(name, className, size) {
    return name && global.VvdIcons ? global.VvdIcons.svg(name, className, size) : '';
  }

  var LEVEL_ICON_SVG = {
    'time-0': 'calendar',
    'time-1': 'calendar-minus',
    'time-2': 'hourglass',
    'time-3': 'timer',
    'time-4': 'flame',
    'urgency-0': 'sprout',
    'urgency-1': 'calendar-minus',
    'urgency-2': 'hourglass',
    'urgency-3': 'timer',
    'urgency-4': 'flame',
    'block-0': 'circle-check',
    'block-1': 'link',
    'block-2': 'barrier-block',
    'block-3': 'wall',
    'impact-0': 'minus',
    'impact-1': 'sprout',
    'impact-2': 'trending-up',
    'impact-3': 'star',
    'impact-4': 'globe',
    'ease-1': 'battery',
    'ease-2': 'battery-low',
    'ease-3': 'battery-half',
    'ease-4': 'battery-full',
    'ease-5': 'battery-charging'
  };

  function levelIconSvg(id) {
    return vvdSvg(LEVEL_ICON_SVG[id], 'level-icon', 14);
  }

  /* Task-type icons (keys match TASK_TYPES.icon / custom picks). */
  S.TASK_TYPE_ICON_SVG = {
    action: 'bolt',
    project: 'folder',
    recurring: 'refresh',
    exploratory: 'search',
    emotional: 'heart',
    communication: 'message-circle',
    deliverable: 'cube',
    process: 'settings',
    thinking: 'bulb',
    material: 'package',
    learning: 'book',
    admin: 'file-text',
    creative: 'aperture',
    finance: 'coin',
    custom: 'tag'
  };

  function taskTypeIconSvg(idOrKey, className) {
    var key = typeof idOrKey === 'string' ? idOrKey : '';
    if (S.TASK_TYPE_BY_ID[key] || isCustomTaskTypeId(key)) {
      key = taskTypeIconKey(key);
    }
    if (key.indexOf('ti-') === 0) key = key.slice(3);
    var cls = className || 'info-task-type-icon';
    var svg = vvdSvg(S.TASK_TYPE_ICON_SVG[key], cls, 14);
    if (svg) return svg;
    var tabler = key && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key) ? key : 'tag';
    return '<i class="ti ti-' + tabler + ' ' + cls + '" aria-hidden="true"></i>';
  }

  /* Due-time period suggestions. */
  var DUE_TIME_PERIOD_ICON_SVG = {
    matin: 'sunrise',
    midi: 'sun',
    'apres-midi': 'cloud-sun',
    soir: 'moon'
  };

  function dueTimePeriodIconSvg(id) {
    return vvdSvg(DUE_TIME_PERIOD_ICON_SVG[id], 'due-date-time-period-icon', 15);
  }

  /* Quick date suggestions. */
  var DUE_DATE_QUICK_ICON_SVG = {
    'cet-apres-midi': 'cloud-sun',
    'demain-matin': 'sunrise',
    'lundi-prochain': 'calendar-days',
    'dans-une-semaine': 'calendar-due',
    'dans-deux-semaines': 'calendar-week'
  };

  function dueDateQuickIconSvg(id) {
    return vvdSvg(DUE_DATE_QUICK_ICON_SVG[id], 'due-date-suggestion-icon', 16);
  }

  // ── 3b. Markdown / smart-card / link helpers ────────────────────────────
  // Description rich text: escape → markdown → optional unfurl / smart cards.
  // Never trust model HTML; all user content goes through escapeHtml first.

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** Max height for Information description preview/editor before scrolling. */
  var INFO_DESC_MAX_HEIGHT_PX = 360;
  var INFO_DESC_MIN_HEIGHT_PX = 72;
  /** Compact empty placeholder / empty editor height (one line + padding). */
  var INFO_DESC_EMPTY_MIN_HEIGHT_PX = 40;

  function safeMarkdownHref(href) {
    var u = String(href || '').trim();
    if (!u) return '';
    if (/^(https?:|mailto:)/i.test(u)) return u;
    return '';
  }

  /**
   * True when clipboard/plain text is a single pasteable URL (not a paragraph).
   * Accepts http(s)/mailto, optional <angle> wrappers, and www.* (→ https).
   */
  function normalizePasteableMarkdownUrl(text) {
    var u = String(text == null ? '' : text).trim();
    if (!u || /\s/.test(u)) return '';
    if (u.charAt(0) === '<' && u.charAt(u.length - 1) === '>') {
      u = u.slice(1, -1).trim();
      if (!u || /\s/.test(u)) return '';
    }
    var safe = safeMarkdownHref(u);
    if (safe) return safe;
    if (/^www\./i.test(u)) return safeMarkdownHref('https://' + u);
    return '';
  }

  /** Reverse of escapeHtml for values extracted from already-escaped markdown. */
  function unescapeHtml(s) {
    return String(s || '')
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }

  // Optional markdown link/image title. Input is HTML-escaped first, so Trello
  // titles like "smartCard-block" arrive as &quot;smartCard-block&quot;.
  // Capture groups: "…", '…', &quot;…&quot;, &#39;…&#39;
  var MD_LINK_TITLE =
    '(?:\\s+(?:"([^"]*)"|\'([^\']*)\'|&quot;(.*?)&quot;|&#39;(.*?)&#39;))?';

  function firstCapture(a, b, c, d) {
    if (a != null && a !== '') return a;
    if (b != null && b !== '') return b;
    if (c != null && c !== '') return c;
    if (d != null && d !== '') return d;
    return '';
  }

  function hostnameFromUrl(url) {
    try {
      return new URL(String(url)).hostname.replace(/^www\./i, '');
    } catch (e) {
      return '';
    }
  }

  function faviconUrlFor(url) {
    var host = hostnameFromUrl(url);
    if (!host) return '';
    return (
      'https://www.google.com/s2/favicons?domain=' +
      encodeURIComponent(host) +
      '&sz=128'
    );
  }

  function normalizeComparableUrl(url) {
    return String(url || '')
      .trim()
      .replace(/\/+$/, '')
      .toLowerCase();
  }

  function labelLooksLikeUrl(label, href) {
    var text = unescapeHtml(String(label || '')).trim();
    if (!text) return false;
    if (/^https?:\/\//i.test(text)) return true;
    return normalizeComparableUrl(text) === normalizeComparableUrl(href);
  }

  /**
   * Decide if a markdown link should render as a Trello-style smart preview.
   * Returns 'block' | 'inline' | ''.
   */
  function smartCardModeForLink(label, href, title) {
    var t = String(title || '').trim().toLowerCase();
    if (t === 'smartcard-block') return 'block';
    if (t === 'smartcard-inline') return 'inline';
    if (!/^https?:\/\//i.test(href || '')) return '';
    // Bare / pasted URLs (label is the URL itself).
    if (labelLooksLikeUrl(label, href)) return 'block';
    return '';
  }

  function renderSmartCardHtml(url, mode) {
    var href = safeMarkdownHref(url);
    if (!href) return '';
    var host = hostnameFromUrl(href);
    var favicon = faviconUrlFor(href);
    var isInline = mode === 'inline';
    var cls =
      'info-md-smartcard' +
      (isInline ? ' info-md-smartcard--inline' : ' info-md-smartcard--block');
    return (
      '<a class="' +
      cls +
      '" href="' +
      escapeHtml(href) +
      '" target="_blank" rel="noopener noreferrer" data-smart-url="' +
      escapeHtml(href) +
      '" data-smart-mode="' +
      (isInline ? 'inline' : 'block') +
      '">' +
      '<span class="info-md-smartcard-media" aria-hidden="true">' +
      (favicon
        ? '<img class="info-md-smartcard-favicon" src="' +
          escapeHtml(favicon) +
          '" alt="" loading="lazy" referrerpolicy="no-referrer" decode="async">'
        : '') +
      '<img class="info-md-smartcard-image" alt="" hidden loading="lazy" referrerpolicy="no-referrer" decode="async">' +
      '</span>' +
      '<span class="info-md-smartcard-body">' +
      '<span class="info-md-smartcard-title">' +
      escapeHtml(host || href) +
      '</span>' +
      (host
        ? '<span class="info-md-smartcard-host">' + escapeHtml(host) + '</span>'
        : '') +
      '</span>' +
      '</a>'
    );
  }

  function renderMarkdownLinkHtml(label, href, title) {
    var url = safeMarkdownHref(href);
    if (!url) return '';
    if (/^mailto:/i.test(url)) {
      return (
        '<a class="info-md-link" href="' +
        escapeHtml(url) +
        '">' +
        label +
        '</a>'
      );
    }
    var mode = smartCardModeForLink(label, url, title);
    if (mode) return renderSmartCardHtml(url, mode);
    return (
      '<a class="info-md-link" href="' +
      escapeHtml(url) +
      '" target="_blank" rel="noopener noreferrer">' +
      label +
      '</a>'
    );
  }

  // ── Link unfurl (title + image) ──────────────────────────────────────
  var LINK_META_STORAGE_KEY = 'tp.linkMeta.v1';
  var LINK_META_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  var linkMetaMemory = Object.create(null);
  var linkMetaInflight = Object.create(null);
  var linkMetaStorageLoaded = false;

  function readLinkMetaStorage() {
    if (linkMetaStorageLoaded) return;
    linkMetaStorageLoaded = true;
    try {
      if (typeof sessionStorage === 'undefined') return;
      var raw = sessionStorage.getItem(LINK_META_STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      Object.keys(parsed).forEach(function (key) {
        var entry = parsed[key];
        if (!entry || typeof entry !== 'object') return;
        if (entry.ts && Date.now() - entry.ts > LINK_META_TTL_MS) return;
        linkMetaMemory[key] = entry;
      });
    } catch (e) {
      /* ignore */
    }
  }

  function writeLinkMetaStorage() {
    try {
      if (typeof sessionStorage === 'undefined') return;
      var out = {};
      var keys = Object.keys(linkMetaMemory);
      // Cap cache size.
      var max = 80;
      var start = Math.max(0, keys.length - max);
      for (var i = start; i < keys.length; i += 1) {
        out[keys[i]] = linkMetaMemory[keys[i]];
      }
      sessionStorage.setItem(LINK_META_STORAGE_KEY, JSON.stringify(out));
    } catch (e) {
      /* ignore */
    }
  }

  function absolutizeUrl(maybeRelative, baseUrl) {
    var s = String(maybeRelative || '').trim();
    if (!s) return '';
    try {
      return new URL(s, baseUrl).href;
    } catch (e) {
      return '';
    }
  }

  function parseLinkMetaFromHtml(html, pageUrl) {
    if (typeof DOMParser === 'undefined') return null;
    var doc;
    try {
      doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    } catch (e) {
      return null;
    }
    function metaContent(selectors) {
      for (var i = 0; i < selectors.length; i += 1) {
        var el = doc.querySelector(selectors[i]);
        if (!el) continue;
        var content = el.getAttribute('content');
        if (content && String(content).trim()) return String(content).trim();
      }
      return '';
    }
    var title =
      metaContent([
        'meta[property="og:title"]',
        'meta[name="twitter:title"]',
        'meta[name="title"]'
      ]) ||
      ((doc.querySelector('title') && doc.querySelector('title').textContent) ||
        '').trim();
    var description = metaContent([
      'meta[property="og:description"]',
      'meta[name="twitter:description"]',
      'meta[name="description"]'
    ]);
    var image = metaContent([
      'meta[property="og:image:secure_url"]',
      'meta[property="og:image"]',
      'meta[name="twitter:image"]',
      'meta[name="twitter:image:src"]'
    ]);
    return {
      title: title,
      description: description,
      image: absolutizeUrl(image, pageUrl),
      logo: '',
      ts: Date.now()
    };
  }

  function fetchLinkMetaMicrolink(url) {
    var endpoint =
      'https://api.microlink.io?url=' +
      encodeURIComponent(url) +
      '&palette=false&audio=false&video=false&iframe=false';
    return fetch(endpoint, { credentials: 'omit' }).then(function (res) {
      if (!res.ok) throw new Error('microlink http ' + res.status);
      return res.json().then(function (json) {
        if (!json || json.status !== 'success' || !json.data) {
          throw new Error('microlink status');
        }
        var data = json.data;
        var image =
          (data.image && (data.image.url || data.image)) ||
          (data.logo && (data.logo.url || data.logo)) ||
          '';
        return {
          title: data.title ? String(data.title) : '',
          description: data.description ? String(data.description) : '',
          image: image ? String(image) : '',
          logo:
            data.logo && (data.logo.url || data.logo)
              ? String(data.logo.url || data.logo)
              : '',
          ts: Date.now()
        };
      });
    });
  }

  function fetchLinkMetaHtmlProxy(url) {
    var endpoint =
      'https://api.allorigins.win/raw?url=' + encodeURIComponent(url);
    return fetch(endpoint, { credentials: 'omit' }).then(function (res) {
      if (!res.ok) throw new Error('proxy http ' + res.status);
      return res.text().then(function (html) {
        var meta = parseLinkMetaFromHtml(html, url);
        if (!meta || (!meta.title && !meta.image)) {
          throw new Error('proxy empty meta');
        }
        return meta;
      });
    });
  }

  /**
   * Fetch Open Graph-ish metadata for a URL (title + image).
   * Cached in memory + sessionStorage. Never throws.
   */
  function fetchLinkPreviewMeta(url) {
    var href = safeMarkdownHref(url);
    if (!href || !/^https?:\/\//i.test(href)) {
      return Promise.resolve(null);
    }
    readLinkMetaStorage();
    if (linkMetaMemory[href]) {
      return Promise.resolve(linkMetaMemory[href]);
    }
    if (linkMetaInflight[href]) return linkMetaInflight[href];

    linkMetaInflight[href] = fetchLinkMetaMicrolink(href)
      .catch(function () {
        return fetchLinkMetaHtmlProxy(href);
      })
      .then(function (meta) {
        var normalized = {
          title: (meta && meta.title) || '',
          description: (meta && meta.description) || '',
          image: (meta && meta.image) || '',
          logo: (meta && meta.logo) || '',
          ts: Date.now()
        };
        linkMetaMemory[href] = normalized;
        writeLinkMetaStorage();
        return normalized;
      })
      .catch(function () {
        var fallback = {
          title: '',
          description: '',
          image: '',
          logo: '',
          ts: Date.now(),
          failed: true
        };
        linkMetaMemory[href] = fallback;
        writeLinkMetaStorage();
        return fallback;
      })
      .then(function (meta) {
        delete linkMetaInflight[href];
        return meta;
      });

    return linkMetaInflight[href];
  }

  function applyLinkPreviewMetaToCard(card, meta) {
    if (!card || !meta) return;
    var titleEl = card.querySelector('.info-md-smartcard-title');
    var hostEl = card.querySelector('.info-md-smartcard-host');
    var imageEl = card.querySelector('.info-md-smartcard-image');
    var faviconEl = card.querySelector('.info-md-smartcard-favicon');
    var mediaEl = card.querySelector('.info-md-smartcard-media');
    var host = hostnameFromUrl(card.getAttribute('data-smart-url') || card.href);
    var title = String(meta.title || '').trim();
    if (titleEl && title) {
      titleEl.textContent = title;
      card.setAttribute('title', title);
    }
    if (hostEl && host) hostEl.textContent = host;
    var image = String(meta.image || meta.logo || '').trim();
    if (imageEl && image && /^https?:\/\//i.test(image)) {
      imageEl.hidden = false;
      imageEl.src = image;
      imageEl.alt = title || host || '';
      if (mediaEl) mediaEl.classList.add('has-image');
      if (faviconEl) faviconEl.hidden = true;
      imageEl.onerror = function () {
        imageEl.hidden = true;
        if (mediaEl) mediaEl.classList.remove('has-image');
        if (faviconEl) faviconEl.hidden = false;
      };
    }
    card.classList.add('is-hydrated');
    if (meta.failed) card.classList.add('is-fallback');
  }

  /**
   * Fill smart-card shells inside a preview root with fetched title/image.
   */
  function hydrateSmartLinkPreviews(root, options) {
    if (!root || !root.querySelectorAll) return Promise.resolve();
    options = options || {};
    var cards = root.querySelectorAll('a.info-md-smartcard[data-smart-url]');
    if (!cards.length) return Promise.resolve();
    var pending = [];
    for (var i = 0; i < cards.length; i += 1) {
      (function (card) {
        if (card.classList.contains('is-hydrated') && !options.force) return;
        var url = card.getAttribute('data-smart-url') || '';
        pending.push(
          fetchLinkPreviewMeta(url).then(function (meta) {
            applyLinkPreviewMetaToCard(card, meta);
          })
        );
      })(cards[i]);
    }
    return Promise.all(pending).then(function () {
      if (typeof options.onDone === 'function') options.onDone();
    });
  }

  // exports
  S.DUE_DATE_QUICK_ICON_SVG = DUE_DATE_QUICK_ICON_SVG;
  S.DUE_TIME_PERIOD_ICON_SVG = DUE_TIME_PERIOD_ICON_SVG;
  S.INFO_DESC_EMPTY_MIN_HEIGHT_PX = INFO_DESC_EMPTY_MIN_HEIGHT_PX;
  S.INFO_DESC_MAX_HEIGHT_PX = INFO_DESC_MAX_HEIGHT_PX;
  S.INFO_DESC_MIN_HEIGHT_PX = INFO_DESC_MIN_HEIGHT_PX;
  S.LABELS = LABELS;
  S.LEVEL_ICON_SVG = LEVEL_ICON_SVG;
  S.LINK_META_STORAGE_KEY = LINK_META_STORAGE_KEY;
  S.LINK_META_TTL_MS = LINK_META_TTL_MS;
  S.MD_LINK_TITLE = MD_LINK_TITLE;
  S.TIER_I = TIER_I;
  S.TIER_I_MAX = TIER_I_MAX;
  S.TIER_I_SCHEME_MAPPED_MAX = TIER_I_SCHEME_MAPPED_MAX;
  S.TRELLO_BADGE_COLOR_COMPLETE = TRELLO_BADGE_COLOR_COMPLETE;
  S.TRELLO_BADGE_COLOR_MUTED = TRELLO_BADGE_COLOR_MUTED;
  S.absolutizeUrl = absolutizeUrl;
  S.applyLinkPreviewMetaToCard = applyLinkPreviewMetaToCard;
  S.dueDateQuickIconSvg = dueDateQuickIconSvg;
  S.dueTimePeriodIconSvg = dueTimePeriodIconSvg;
  S.escapeHtml = escapeHtml;
  S.faviconUrlFor = faviconUrlFor;
  S.fetchLinkMetaHtmlProxy = fetchLinkMetaHtmlProxy;
  S.fetchLinkMetaMicrolink = fetchLinkMetaMicrolink;
  S.fetchLinkPreviewMeta = fetchLinkPreviewMeta;
  S.firstCapture = firstCapture;
  S.hostnameFromUrl = hostnameFromUrl;
  S.hydrateSmartLinkPreviews = hydrateSmartLinkPreviews;
  S.labelLooksLikeUrl = labelLooksLikeUrl;
  S.levelIconSvg = levelIconSvg;
  S.linkMetaInflight = linkMetaInflight;
  S.linkMetaMemory = linkMetaMemory;
  S.linkMetaStorageLoaded = linkMetaStorageLoaded;
  S.normalizeComparableUrl = normalizeComparableUrl;
  S.normalizePasteableMarkdownUrl = normalizePasteableMarkdownUrl;
  S.parseLinkMetaFromHtml = parseLinkMetaFromHtml;
  S.readLinkMetaStorage = readLinkMetaStorage;
  S.renderMarkdownLinkHtml = renderMarkdownLinkHtml;
  S.renderSmartCardHtml = renderSmartCardHtml;
  S.safeMarkdownHref = safeMarkdownHref;
  S.smartCardModeForLink = smartCardModeForLink;
  S.taskTypeIconSvg = taskTypeIconSvg;
  S.unescapeHtml = unescapeHtml;
  S.writeLinkMetaStorage = writeLinkMetaStorage;
})(typeof window !== 'undefined' ? window : this);
