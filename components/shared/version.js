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

  // Inline SVG: some pages that show the notice do not load the icon font.
  const ICONS = {
    sparkles: 'M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m0 -12a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2m-7 12a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6',
    refresh: 'M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4',
    clock: 'M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0M12 7v5l3 3',
  };
  const icon = (name) => '<svg class="cu-svg" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>';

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
      const next = urlWithBuild(global.location.href, remote);
      if (!next) return;
      try {
        if (global.sessionStorage) global.sessionStorage.setItem(RELOAD_KEY, remote);
      } catch (e2) {
        /* private mode */
      }
      global.location.replace(next);
    }

    let notified = '';
    function showNotice(remote, info) {
      if (notified === remote || doc.getElementById('cerveau-update')) return;
      if (!doc.body) {
        doc.addEventListener('DOMContentLoaded', () => showNotice(remote, info), { once: true });
        return;
      }
      notified = remote;
      if (!doc.getElementById('cerveau-update-css')) {
        const style = doc.createElement('style');
        style.id = 'cerveau-update-css';
        // App theme tokens first; the fallbacks follow data-color-mode on pages without them.
        style.textContent = ':root[data-color-mode=dark] #cerveau-update{--cu-bg:#22272b;--cu-tx:#dee4ea;--cu-sub:#9fadbc;--cu-line:rgba(166,197,226,.2);--cu-go:#579dff;--cu-go-tx:#1d2125}'
          + '#cerveau-update{position:fixed;inset:0;z-index:2147483000;display:flex;box-sizing:border-box;padding:24px;overflow:hidden;'
          + 'background:rgba(9,30,66,.55);color:var(--tp-text,var(--cu-tx,#172b4d));'
          + 'font:17px/1.45 var(--tp-font,Lexend,system-ui,-apple-system,"Segoe UI",sans-serif);animation:cerveau-up .25s ease-out}'
          + '#cerveau-update .cu-card{display:flex;flex-direction:column;gap:20px;box-sizing:border-box;margin:auto;'
          + 'width:min(760px,100%);min-height:min(560px,100%);max-height:100%;overflow:auto;padding:40px;'
          + 'border-radius:var(--tp-r-panel,12px);background:var(--tp-surface,var(--cu-bg,#fff));'
          + 'border:1px solid var(--tp-border,var(--cu-line,rgba(9,30,66,.14)));box-shadow:0 24px 64px rgba(0,0,0,.3)}'
          + '#cerveau-update .cu-card>*{flex-shrink:0}'
          + '#cerveau-update .cu-ic{display:flex;justify-content:center;color:var(--tp-primary,var(--cu-go,#0c66e4))}'
          + '#cerveau-update .cu-ic .cu-svg{font-size:56px}'
          + '#cerveau-update .cu-tx{text-align:center;font-size:28px;font-weight:600;line-height:1.3}'
          + '#cerveau-update .cu-ver{display:block;margin-top:8px;color:var(--tp-text-muted,var(--cu-sub,#626f86));font:13px ui-monospace,Consolas,monospace}'
          + '#cerveau-update .cu-card>.cu-new{flex:1 1 auto;min-height:64px;overscroll-behavior:contain;margin:0;padding:20px 0 0 22px;overflow:auto;'
          + 'border-top:1px solid var(--tp-border,var(--cu-line,rgba(9,30,66,.14)));color:var(--tp-text-subtle,var(--cu-sub,#44546f))}'
          + '#cerveau-update .cu-new li{margin:0 0 10px}'
          + '#cerveau-update .cu-row{display:flex;justify-content:center;flex-wrap:wrap;gap:12px;margin-top:auto}'
          + '#cerveau-update button{display:flex;align-items:center;justify-content:center;gap:8px;font:inherit;border:0;'
          + 'border-radius:var(--tp-r-ctl,8px);padding:14px 28px;cursor:pointer}'
          + '#cerveau-update button .cu-svg{font-size:20px;flex-shrink:0}'
          + '#cerveau-update .cu-go{min-width:240px;font-weight:600;background:var(--tp-primary,var(--cu-go,#0c66e4));color:var(--tp-primary-text,var(--cu-go-tx,#fff))}'
          + '#cerveau-update .cu-go:hover{filter:brightness(1.1)}'
          + '#cerveau-update .cu-x{background:transparent;color:var(--tp-text-muted,var(--cu-sub,#626f86))}'
          + '#cerveau-update .cu-x:hover{color:var(--tp-text,var(--cu-tx,#172b4d))}'
          + '@media (max-width:600px){#cerveau-update{padding:8px 8px max(8px,env(safe-area-inset-bottom))}#cerveau-update .cu-card{min-height:100%;'
          + 'padding:24px 20px;gap:16px}#cerveau-update .cu-tx{font-size:22px}'
          + '#cerveau-update .cu-row button{width:100%}}'
          + '@media (max-height:600px){#cerveau-update{padding:8px}#cerveau-update .cu-card{min-height:100%;gap:8px;padding:12px 16px}'
          + '#cerveau-update .cu-ic{display:none}#cerveau-update .cu-tx{font-size:20px}#cerveau-update button{padding:8px 20px}'
          + '#cerveau-update .cu-row button{width:auto;min-width:0}}'
          + '@keyframes cerveau-up{from{opacity:0}to{opacity:1}}';
        doc.head.appendChild(style);
      }
      const box = doc.createElement('div');
      box.id = 'cerveau-update';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', 'Nouvelle version disponible');
      const ic = doc.createElement('span');
      ic.className = 'cu-ic';
      ic.innerHTML = icon('sparkles');
      const tx = doc.createElement('span');
      tx.className = 'cu-tx';
      tx.textContent = 'Une nouvelle version est disponible, veuillez actualiser.';
      const ver = doc.createElement('span');
      ver.className = 'cu-ver';
      ver.textContent = 'Version ' + remote + (running ? ' (actuelle : ' + running + ')' : '');
      tx.appendChild(ver);
      const go = doc.createElement('button');
      go.type = 'button';
      go.className = 'cu-go';
      go.innerHTML = icon('refresh') + '<span>Actualiser</span>';
      go.addEventListener('click', () => reloadTo(remote));
      const x = doc.createElement('button');
      x.type = 'button';
      x.className = 'cu-x';
      x.innerHTML = icon('clock') + '<span>Plus tard</span>';
      x.addEventListener('click', () => box.remove());
      const card = doc.createElement('div');
      card.className = 'cu-card';
      card.append(ic, tx);
      const latest = info && Array.isArray(info.releases) && info.releases[0];
      if (latest && Array.isArray(latest.items) && latest.items.length) {
        const list = doc.createElement('ul');
        list.className = 'cu-new';
        latest.items.slice(0, 8).forEach((text) => {
          const li = doc.createElement('li');
          li.textContent = String(text).replace(/[`*_]/g, '');
          list.appendChild(li);
        });
        card.appendChild(list);
      }
      const row = doc.createElement('div');
      row.className = 'cu-row';
      row.append(go, x);
      card.appendChild(row);
      box.appendChild(card);
      doc.body.appendChild(box);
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
