(function (global) {
  const SINGULAR_UNITS = {
    second: 'une seconde',
    minute: 'une minute',
    hour: 'une heure',
    day: 'un jour',
    week: 'une semaine',
    month: 'un mois',
    year: 'une année',
  };

  const PLURAL_UNITS = {
    second: 'secondes',
    minute: 'minutes',
    hour: 'heures',
    day: 'jours',
    week: 'semaines',
    month: 'mois',
    year: 'années',
  };

  function unitPhrase(n, unit) {
    if (n === 1) return SINGULAR_UNITS[unit] || `un ${unit}`;
    return `${n} ${PLURAL_UNITS[unit] || `${unit}s`}`;
  }

  function formatUtc(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'horodatage invalide';
    const pad = (v) => String(v).padStart(2, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} `
      + `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
  }

  function relativeAgo(iso) {
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return 'à une date inconnue';

    let elapsedSec = Math.round((Date.now() - then) / 1000);

    if (elapsedSec < 0) {
      if (elapsedSec > -90) return 'à l\'instant';
      elapsedSec = Math.abs(elapsedSec);
    }

    if (elapsedSec < 45) return 'à l\'instant';

    const tiers = [
      ['year', 31536000],
      ['month', 2592000],
      ['week', 604800],
      ['day', 86400],
      ['hour', 3600],
      ['minute', 60],
      ['second', 1],
    ];

    for (const [unit, size] of tiers) {
      const count = Math.floor(elapsedSec / size);
      if (count >= 1) {
        return `il y a ${unitPhrase(count, unit)}`;
      }
    }

    return 'à l\'instant';
  }

  function updatedLabel(iso) {
    const ago = relativeAgo(iso);
    const prefix = 'Binaires de l\'application Blue List mis à jour';
    return ago === 'à l\'instant' ? `${prefix} à l\'instant` : `${prefix} ${ago}`;
  }

  function parseTimestampMs(value) {
    if (value == null || value === '') return NaN;
    const ms = new Date(value).getTime();
    return Number.isNaN(ms) ? NaN : ms;
  }

  function lastModifiedMs(response) {
    const header = response.headers && response.headers.get('Last-Modified');
    if (!header) return NaN;
    return parseTimestampMs(header);
  }

  async function headLastModified(url) {
    try {
      const res = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      if (!res.ok) return NaN;
      return lastModifiedMs(res);
    } catch {
      return NaN;
    }
  }

  function resolveBuiltAt(builtAtIso, ...otherMs) {
    const candidates = [parseTimestampMs(builtAtIso), ...otherMs]
      .filter((ms) => !Number.isNaN(ms));
    if (!candidates.length) throw new Error('build info not found');
    return new Date(Math.max(...candidates)).toISOString();
  }

  async function fetchBuiltAt(url, probeUrl) {
    const [buildRes, probeMs] = await Promise.all([
      fetch(url, { cache: 'no-store' }),
      probeUrl ? headLastModified(probeUrl) : Promise.resolve(NaN),
    ]);
    if (!buildRes.ok) throw new Error('build info not found');
    const info = await buildRes.json();
    const { builtAt, releases } = info;
    const resolved = resolveBuiltAt(builtAt, lastModifiedMs(buildRes), probeMs);
    global.BuildVersion.current = resolved;
    global.BuildVersion.commit = info.commit || '';
    global.BuildVersion.version = info.version || '';
    global.BuildVersion.runUrl = info.runUrl || '';
    global.BuildVersion.releases = Array.isArray(releases) ? releases : [];
    return resolved;
  }

  /**
   * `Nom · mis à jour il y a …` for a title bar. Never rejects and never waits longer than
   * `timeoutMs` (a modal must not open late): it falls back to the plain name.
   */
  function titleWithAge(name, url, probeUrl, timeoutMs) {
    let timer = null;
    const late = new Promise((resolve) => {
      timer = global.setTimeout(() => resolve(''), timeoutMs || 1200);
    });
    const built = fetchBuiltAt(url, probeUrl).then((iso) => iso, () => '');
    return Promise.race([built, late]).then((iso) => {
      global.clearTimeout(timer);
      return iso ? `${name} · mis à jour ${relativeAgo(iso)}` : name;
    });
  }

  /** True when the page HTML is an older deploy than build-info.json. */
  function needsReload(running, remote, busy, alreadyTried) {
    if (!running || !remote || running === remote) return false;
    if (busy) return false;
    if (alreadyTried && alreadyTried === remote) return false;
    return true;
  }

  /** Page URL that misses the cached HTML. '' when it already carries this build. */
  function urlWithBuild(href, commit) {
    const u = new URL(href);
    if (u.searchParams.get('v') === commit) return '';
    u.searchParams.set('v', commit);
    return u.href;
  }

  function pageBusy() {
    const el = global.document && global.document.activeElement;
    if (!el || el === global.document.body || el === global.document.documentElement) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    return false;
  }

  const RELOAD_KEY = 'cerveau-build-reload';
  // Every request counts against the Cloudflare daily quota: ask rarely, and never from a hidden tab.
  const POLL_MS = 300000;
  const MIN_GAP_MS = 60000;
  const NOTICE_MS = 15000;

  // Inline SVG: some pages that show the notice do not load the icon font.
  const icon = (name) => (global.VvdIcons ? global.VvdIcons.svg(name, 'cu-svg', 16) : '');

  function watchBuild() {
    const doc = global.document;
    if (!doc || typeof doc.querySelector !== 'function' || !global.location || typeof global.fetch !== 'function') {
      return;
    }
    // Pages that only borrow the age label (card-open.html) must not reload themselves on a new deploy.
    if (doc.documentElement && doc.documentElement.getAttribute('data-build-watch') === 'off') return;
    const meta = doc.querySelector('meta[name="cerveau-build"]');
    const running = (meta && meta.getAttribute && meta.getAttribute('content')) || '';
    if (!running) return;

    function reloadTo(remote) {
      try {
        if (global.sessionStorage) global.sessionStorage.setItem(RELOAD_KEY, remote);
      } catch (e2) {
        /* private mode */
      }
      const next = urlWithBuild(global.location.href, remote);
      // An address already carrying this build still has to load again, or the button does nothing.
      if (next) global.location.replace(next);
      else global.location.reload();
    }

    let notified = '';
    function showNotice(remote, info) {
      if (notified === remote || doc.getElementById('cerveau-update')) return;
      if (!doc.body) {
        doc.addEventListener('DOMContentLoaded', () => showNotice(remote, info), { once: true });
        return;
      }
      notified = remote;
      const release = info && Array.isArray(info.releases) && info.releases[0];
      // The open app has a bell in its header: the notice waits there instead of floating.
      if (global.TpNotices && global.TpNotices.hasBell()) {
        const news = release && Array.isArray(release.items) ? release.items.slice(0, 3) : [];
        global.TpNotices.add({
          id: 'update', kind: 'update', icon: 'sparkles',
          title: 'Nouvelle version disponible',
          text: news.map((text) => String(text).replace(/[`*_]/g, '')).join('\n'),
          action: 'Actualiser', run: () => reloadTo(remote),
        });
        return;
      }
      if (!doc.getElementById('cerveau-update-css')) {
        const style = doc.createElement('style');
        style.id = 'cerveau-update-css';
        // App theme tokens first; the fallbacks follow data-color-mode on pages without them.
        style.textContent = ':root[data-color-mode=dark] #cerveau-update{--cu-bg:#22272b;--cu-tx:#dee4ea;--cu-sub:#9fadbc;--cu-line:rgba(166,197,226,.2);--cu-go:#579dff;--cu-go-tx:#1d2125}'
          + '#cerveau-update{position:fixed;right:16px;top:56px;z-index:2147483000;display:flex;flex-direction:column;gap:10px;'
          + 'box-sizing:border-box;width:min(340px,calc(100vw - 32px));max-height:calc(100vh - 32px);padding:12px;'
          + 'border-radius:var(--tp-r-panel,12px);background:var(--tp-surface,var(--cu-bg,#fff));color:var(--tp-text,var(--cu-tx,#172b4d));'
          + 'border:1px solid var(--tp-border,var(--cu-line,rgba(9,30,66,.14)));box-shadow:0 8px 28px rgba(0,0,0,.3);'
          + 'font:14px/1.45 var(--tp-font,Lexend,system-ui,-apple-system,"Segoe UI",sans-serif);animation:cerveau-up .25s ease-out}'
          + '#cerveau-update .cu-head{display:flex;align-items:center;gap:8px}'
          + '#cerveau-update .cu-ic{display:flex;flex-shrink:0;color:var(--tp-primary,var(--cu-go,#0c66e4))}'
          + '#cerveau-update .cu-ic .cu-svg{width:28px;height:28px}'
          + '#cerveau-update .cu-tx{flex:1;font-weight:600}'
          + '#cerveau-update .cu-more{min-height:0;overflow:auto;overscroll-behavior:contain;color:var(--tp-text-subtle,var(--cu-sub,#44546f))}'
          + '#cerveau-update .cu-more[hidden]{display:none}'
          + '#cerveau-update .cu-ver{color:var(--tp-text-muted,var(--cu-sub,#626f86));font:12px ui-monospace,Consolas,monospace}'
          + '#cerveau-update .cu-new{margin:8px 0 0;padding-left:18px}'
          + '#cerveau-update .cu-new li{margin:0 0 6px}'
          + '#cerveau-update button{display:flex;flex-shrink:0;align-items:center;justify-content:center;gap:8px;font:inherit;border:0;'
          + 'border-radius:var(--tp-r-ctl,8px);cursor:pointer}'
          + '#cerveau-update button .cu-svg{width:18px;height:18px;flex-shrink:0}'
          + '#cerveau-update .cu-btn{width:32px;height:32px;padding:0;background:transparent;color:var(--tp-text-muted,var(--cu-sub,#626f86))}'
          + '#cerveau-update .cu-btn:hover{color:var(--tp-text,var(--cu-tx,#172b4d));background:var(--tp-border,var(--cu-line,rgba(9,30,66,.14)))}'
          + '#cerveau-update .cu-go{padding:8px 16px;font-weight:600;background:var(--tp-primary,var(--cu-go,#0c66e4));color:var(--tp-primary-text,var(--cu-go-tx,#fff))}'
          + '#cerveau-update .cu-go:hover{filter:brightness(1.1)}'
          + '@media (max-width:600px){#cerveau-update{right:8px;width:calc(100vw - 16px);max-height:calc(100vh - 96px)}}'
          + '@keyframes cerveau-up{from{opacity:0}to{opacity:1}}';
        doc.head.appendChild(style);
      }
      const el = (tag, cls, html) => {
        const n = doc.createElement(tag);
        n.className = cls;
        if (html) n.innerHTML = html;
        return n;
      };
      const button = (cls, label, html) => {
        const n = el('button', cls, html);
        n.type = 'button';
        n.setAttribute('aria-label', label);
        n.title = label;
        return n;
      };
      const box = el('div', '');
      box.id = 'cerveau-update';
      box.setAttribute('role', 'status');

      const head = el('div', 'cu-head');
      const tx = el('span', 'cu-tx');
      tx.textContent = 'Nouvelle version disponible';
      const toggle = button('cu-btn', 'Voir les nouveautés', icon('chevron-up'));
      const close = button('cu-btn', 'Fermer', icon('x'));
      head.append(el('span', 'cu-ic', icon('sparkles')), tx, toggle, close);

      const more = el('div', 'cu-more');
      more.hidden = true;
      const ver = el('div', 'cu-ver');
      ver.textContent = 'Version ' + remote + ' (actuelle : ' + running + ')';
      more.appendChild(ver);
      const latest = info && Array.isArray(info.releases) && info.releases[0];
      if (latest && Array.isArray(latest.items) && latest.items.length) {
        const list = el('ul', 'cu-new');
        latest.items.slice(0, 8).forEach((text) => {
          const li = doc.createElement('li');
          li.textContent = String(text).replace(/[`*_]/g, '');
          list.appendChild(li);
        });
        more.appendChild(list);
      }

      const go = button('cu-go', 'Actualiser', icon('refresh') + '<span>Actualiser</span>');
      go.addEventListener('click', () => {
        go.disabled = true;
        go.innerHTML = icon('refresh') + '<span>Actualisation…</span>';
        reloadTo(remote);
      });

      // Leaves by itself, unless it is being read (expanded or under the pointer).
      let timer = null;
      let over = false;
      const hold = () => global.clearTimeout(timer);
      const arm = () => {
        hold();
        if (more.hidden && !over) timer = global.setTimeout(() => box.remove(), NOTICE_MS);
      };
      box.addEventListener('pointerenter', () => { over = true; hold(); });
      box.addEventListener('pointerleave', () => { over = false; arm(); });
      close.addEventListener('click', () => { hold(); box.remove(); });
      toggle.addEventListener('click', () => {
        more.hidden = !more.hidden;
        const label = more.hidden ? 'Voir les nouveautés' : 'Réduire';
        toggle.title = label;
        toggle.setAttribute('aria-label', label);
        toggle.setAttribute('aria-expanded', String(!more.hidden));
        toggle.innerHTML = icon(more.hidden ? 'chevron-up' : 'chevron-down');
        arm();
      });

      box.append(head, more, go);
      doc.body.appendChild(box);
      arm();
    }

    let asked = 0;
    function tick() {
      if (doc.hidden || Date.now() - asked < MIN_GAP_MS) return;
      asked = Date.now();
      const infoUrl = new URL('build-info.json', global.location.href);
      infoUrl.searchParams.set('t', String(Date.now()));
      global.fetch(infoUrl.href, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((info) => {
          const remote = (info && info.commit) || '';
          // A visible page asks; a hidden Trello iframe has nobody to ask and reloads itself.
          if (global.top === global.self) {
            if (needsReload(running, remote, false, notified)) showNotice(remote, info);
            return;
          }
          let tried = '';
          try {
            tried = global.sessionStorage ? global.sessionStorage.getItem(RELOAD_KEY) || '' : '';
          } catch (e) {
            tried = '';
          }
          if (!needsReload(running, remote, pageBusy(), tried)) return;
          reloadTo(remote);
        })
        .catch(() => {});
    }

    // The open app keeps one frame per view (view-stack.js): the page that owns them does the asking.
    if (global.name === 'work-view' && global.parent !== global) return;

    tick();
    global.setInterval(tick, POLL_MS);
    doc.addEventListener('visibilitychange', () => {
      if (!doc.hidden) tick();
    });
    doc.addEventListener('focusout', () => {
      global.setTimeout(tick, 400);
    });
  }

  global.BuildVersion = {
    formatUtc,
    relativeAgo,
    updatedLabel,
    parseTimestampMs,
    resolveBuiltAt,
    fetchBuiltAt,
    titleWithAge,
    needsReload,
    urlWithBuild,
  };

  watchBuild();
})(window);
