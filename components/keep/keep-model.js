/*
 * Role: pure model of the Notes app (a Google Keep clone). A note is a Documents card (see DocsModel):
 * title, Markdown body, and flags stored in the hidden `keep:` meta line (pin, arch, hide, color=name, pct=0..100 progress, ord=position among its group).
 * Body lines `- [ ] x` / `- [x] x` are checklist items, every other line is plain text.
 * No DOM, no Trello. Exposes window.KeepModel (no bundler).
 */
(function (global) {
  'use strict';

  var COLORS = ['yellow', 'green', 'blue', 'pink', 'purple', 'gray'];
  var RE_ITEM = /^([ \t]*)[-*+]\s+\[( |x|X)\](?:[ \t]+(.*))?$/;

  function fold(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** body -> [{ t:'item', text, checked } | { t:'text', text }] */
  function parseLines(body) {
    var raw = String(body == null ? '' : body).replace(/\r\n?/g, '\n');
    if (!raw) return [];
    return raw.split('\n').map(function (line) {
      var m = RE_ITEM.exec(line);
      if (m) return { t: 'item', text: m[3] || '', checked: m[2] !== ' ', indent: m[1] };
      return { t: 'text', text: line };
    });
  }

  function serializeLines(lines) {
    return (lines || [])
      .map(function (l) {
        return l.t === 'item' ? (l.indent || '') + '- [' + (l.checked ? 'x' : ' ') + '] ' + l.text : l.text;
      })
      .join('\n')
      .replace(/\s+$/, '');
  }

  function isList(body) {
    return parseLines(body).some(function (l) { return l.t === 'item'; });
  }

  /** Text note <-> checklist. Blank text lines are dropped when making a list. */
  function toList(body) {
    return serializeLines(
      parseLines(body)
        .filter(function (l) { return l.t === 'item' || l.text.trim(); })
        .map(function (l) { return l.t === 'item' ? l : { t: 'item', text: l.text.trim(), checked: false }; }),
    );
  }

  function toText(body) {
    return serializeLines(parseLines(body).map(function (l) { return { t: 'text', text: l.text }; }));
  }

  /** Done items sink below the open ones (the order inside each group is kept). */
  function sinkDone(body) {
    var lines = parseLines(body);
    var open = [];
    var done = [];
    var tail = [];
    var seenItem = false;
    lines.forEach(function (l) {
      if (l.t !== 'item') {
        (seenItem ? tail : open).push(l);
        return;
      }
      seenItem = true;
      (l.checked ? done : open).push(l);
    });
    return serializeLines(open.concat(done, tail));
  }

  /**
   * Body shown on a card: the card already shows the title, so a first heading that repeats it
   * (`# Titre` or `## Titre`, same text once folded) is dropped. Other headings stay.
   */
  function bodyWithoutTitle(body, title) {
    var raw = String(body == null ? '' : body).replace(/\r\n?/g, '\n');
    var m = /^#{1,6}[ \t]+(.*?)[ \t]*#*[ \t]*(\n|$)/.exec(raw);
    if (!m || !fold(title) || fold(m[1]) !== fold(title)) return raw;
    return raw.slice(m[0].length).replace(/^\n+/, '');
  }

  /** No indented list line: moving done items below the open ones cannot break a nested list. */
  function isFlatList(body) {
    return !/^\s+(?:[-*+]|\d+\.)\s/m.test(String(body || ''));
  }

  function toggleItem(body, index) {
    var lines = parseLines(body);
    var n = -1;
    lines.forEach(function (l) {
      if (l.t !== 'item') return;
      n++;
      if (n === index) l.checked = !l.checked;
    });
    return serializeLines(lines);
  }

  /* ── flags (the `keep:` meta line) ───────────────────────────────── */

  function parseFlags(str) {
    var out = { pin: false, arch: false, hide: false, color: '', pct: 0, ord: null };
    String(str || '').split(',').forEach(function (p) {
      p = p.trim().toLowerCase();
      if (p === 'pin') out.pin = true;
      else if (p === 'arch') out.arch = true;
      else if (p === 'hide') out.hide = true;
      else if (p.indexOf('color=') === 0 && COLORS.indexOf(p.slice(6)) >= 0) out.color = p.slice(6);
      else if (/^pct=\d{1,3}$/.test(p)) out.pct = clampPct(p.slice(4));
      else if (/^ord=-?\d+(\.\d{1,4})?$/.test(p)) out.ord = Number(p.slice(4));
    });
    return out;
  }

  function clampPct(v) {
    v = Math.round(Number(v));
    return isFinite(v) ? Math.max(0, Math.min(100, v)) : 0;
  }

  function cleanOrd(v) {
    if (v == null || v === '') return null;
    v = Number(v);
    return isFinite(v) ? Math.round(v * 1e4) / 1e4 : null;
  }

  function isDone(note) {
    return clampPct(note && note.pct) >= 100;
  }

  function flagString(note) {
    var out = [];
    if (note.pin) out.push('pin');
    if (note.arch) out.push('arch');
    if (note.hide) out.push('hide');
    if (note.color && COLORS.indexOf(note.color) >= 0) out.push('color=' + note.color);
    if (clampPct(note.pct) > 0) out.push('pct=' + clampPct(note.pct));
    var ord = cleanOrd(note.ord);
    if (ord != null) out.push('ord=' + ord.toFixed(4).replace(/\.?0+$/, ''));
    return out.join(',');
  }

  /** A Documents entry (DocsTrello.listDocs / loadDoc) -> a note. `props` keeps tags and people untouched. */
  function fromDoc(doc) {
    var props = (doc && doc.props) || null;
    var f = parseFlags(props && props.keep);
    return {
      id: String(doc.id),
      title: doc.title === 'Sans titre' ? '' : String(doc.title || ''),
      body: String(doc.body || ''),
      pin: f.pin,
      arch: f.arch,
      hide: f.hide,
      color: f.color,
      pct: f.pct,
      ord: f.ord,
      rev: doc.rev || 1,
      updatedAt: doc.updatedAt || '',
      props: props,
    };
  }

  /** What is compared and sent: title, body, flags. */
  function snapshot(note) {
    return JSON.stringify([String(note.title || ''), String(note.body || '').replace(/\s+$/, ''), flagString(note)]);
  }

  function propsFor(note) {
    var base = note.props || {};
    return { tags: base.tags || [], people: base.people || [], keep: flagString(note) };
  }

  function blank(id) {
    return { id: id, title: '', body: '', pin: false, arch: false, hide: false, color: '', pct: 0, ord: null, rev: 1, updatedAt: '', props: null };
  }

  function isEmpty(note) {
    return !String(note.title || '').trim() && !String(note.body || '').trim();
  }

  /** A composed note worth keeping: a title, or items. A body that is only an empty "- [ ]" is nothing. */
  function hasContent(note) {
    var items = serializeLines(parseLines(note.body)).trim();
    return !!(String(note.title || '').trim() || (items && items !== '- [ ]'));
  }

  /** Whether an autosave of a draft is due: something worth keeping that differs from the last saved snapshot. */
  function draftDue(note, lastSnapshot) {
    return hasContent(note) && snapshot(note) !== lastSnapshot;
  }

  /** Pinned first; then notes with no position yet (new ones, most recent first); then the dragged order (ord). */
  /** When a note was created: a Trello id starts with its creation time (hex seconds), a local id carries it in base 36. */
  function createdMs(note) {
    var id = String((note && note.id) || '');
    var m = /^[0-9a-f]{24}$/.test(id) ? parseInt(id.slice(0, 8), 16) * 1000 : /^local-([0-9a-z]{8})/.test(id) ? parseInt(id.slice(6, 14), 36) : 0;
    if (m > 0) return m;
    var u = Date.parse(note && note.updatedAt);
    return isNaN(u) ? 0 : u;
  }

  function updatedMs(note) {
    var u = Date.parse(note && note.updatedAt);
    return isNaN(u) ? 0 : u;
  }

  /** "il y a 3 h", "il y a 2 j", "il y a 1 an": how long ago `ms` was. */
  function agoLabel(ms, now) {
    var s = Math.max(0, Math.round(((now == null ? Date.now() : now) - ms) / 1000));
    if (s < 60) return "à l\u2019instant";
    var min = Math.floor(s / 60);
    if (min < 60) return 'il y a ' + min + ' min';
    var h = Math.floor(min / 60);
    if (h < 24) return 'il y a ' + h + ' h';
    var d = Math.floor(h / 24);
    if (d < 30) return 'il y a ' + d + ' j';
    var mo = Math.floor(d / 30.44);
    if (mo < 12) return 'il y a ' + mo + ' mois';
    var y = Math.floor(d / 365.25);
    return 'il y a ' + y + (y > 1 ? ' ans' : ' an');
  }

  /** The date line a card shows for the active sort: created or edited, relative to now. '' when the sort is not a date one. */
  function dateStamp(note, mode, now) {
    var created = mode === 'created-desc' || mode === 'created-asc';
    var edited = mode === 'updated-desc' || mode === 'updated-asc';
    if (!created && !edited) return '';
    var ms = created ? createdMs(note) : updatedMs(note);
    if (!ms) return '';
    return (created ? 'Créée ' : 'Modifiée ') + agoLabel(ms, now);
  }

  var SORTS = [
    { id: 'manual', label: 'Ordre manuel', icon: 'hand-move' },
    { id: 'created-desc', label: 'Créées récemment', icon: 'calendar-plus' },
    { id: 'created-asc', label: 'Créées en premier', icon: 'calendar-minus' },
    { id: 'updated-desc', label: 'Modifiées récemment', icon: 'clock' },
    { id: 'updated-asc', label: 'Modifiées il y a longtemps', icon: 'history' },
    { id: 'title', label: 'Titre A à Z', icon: 'sort-ascending-letters' },
  ];

  /** Pinned notes first, then `mode` (see SORTS). The manual order is the drag-and-drop one. */
  function sortNotes(notes, mode) {
    var by = {
      'created-desc': function (a, b) { return createdMs(b) - createdMs(a); },
      'created-asc': function (a, b) { return createdMs(a) - createdMs(b); },
      'updated-desc': function (a, b) { return updatedMs(b) - updatedMs(a); },
      'updated-asc': function (a, b) { return updatedMs(a) - updatedMs(b); },
      title: function (a, b) {
        var ta = String(a.title || a.body || '').trim();
        var tb = String(b.title || b.body || '').trim();
        return ta.localeCompare(tb, 'fr', { sensitivity: 'base', numeric: true });
      },
    }[mode];
    return (notes || []).slice().sort(function (a, b) {
      if (!!a.pin !== !!b.pin) return a.pin ? -1 : 1;
      if (by) {
        var d = by(a, b);
        if (d) return d;
      }
      var ao = cleanOrd(a.ord);
      var bo = cleanOrd(b.ord);
      if (ao != null && bo != null && ao !== bo) return ao - bo;
      if ((ao == null) !== (bo == null)) return ao == null ? -1 : 1;
      return a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0;
    });
  }

  /**
   * Drag and drop inside one group (already sorted). `index` is where the dragged note lands among the OTHER notes of the group.
   * Returns the notes whose ord changes: normally only the dragged one (midpoint between its neighbours, like TableModel.dropPos),
   * all of them (renumbered 1024, 2048...) when a neighbour has no ord yet or the gap got too small. [] when nothing moves.
   */
  function reorderPlan(group, movedId, index) {
    var list = group || [];
    var rest = list.filter(function (n) { return n.id !== movedId; });
    var moved = list.filter(function (n) { return n.id === movedId; })[0];
    if (!moved) return [];
    var at = Math.max(0, Math.min(rest.length, index | 0));
    var finalOrder = rest.slice(0, at).concat([moved], rest.slice(at));
    if (finalOrder.every(function (n, i) { return n === list[i]; })) return [];
    var prev = at > 0 ? cleanOrd(rest[at - 1].ord) : null;
    var next = at < rest.length ? cleanOrd(rest[at].ord) : null;
    var prevOk = at === 0 || prev != null;
    var nextOk = at === rest.length || next != null;
    if (prevOk && nextOk) {
      var ord = null;
      if (prev == null && next == null) ord = 1024;
      else if (prev == null) ord = next - 1024;
      else if (next == null) ord = prev + 1024;
      else if (next - prev >= 0.01) ord = (prev + next) / 2;
      if (ord != null) return [{ id: movedId, ord: cleanOrd(ord) }];
    }
    var out = [];
    finalOrder.forEach(function (n, i) {
      var o = (i + 1) * 1024;
      if (cleanOrd(n.ord) !== o) out.push({ id: n.id, ord: o });
    });
    return out;
  }

  function matches(note, query) {
    var q = fold(query);
    if (!q) return true;
    return fold(note.title + ' ' + toText(note.body)).indexOf(q) >= 0;
  }

  /**
   * One note changed here and maybe elsewhere. `base` is what both sides last agreed on.
   *  same  : nothing differs        push : only this device changed   pull : only the other side changed
   *  copy  : both changed differently (keep both, nothing is lost)
   */
  function resolve(base, local, remote) {
    var l = snapshot(local);
    var r = snapshot(remote);
    if (l === r) return 'same';
    var b = base ? snapshot(base) : null;
    if (b !== null && r === b) return 'push';
    if (b !== null && l === b) return 'pull';
    return 'copy';
  }

  global.KeepModel = {
    COLORS: COLORS,
    parseLines: parseLines,
    serializeLines: serializeLines,
    isList: isList,
    toList: toList,
    toText: toText,
    sinkDone: sinkDone,
    toggleItem: toggleItem,
    isFlatList: isFlatList,
    bodyWithoutTitle: bodyWithoutTitle,
    parseFlags: parseFlags,
    flagString: flagString,
    fromDoc: fromDoc,
    snapshot: snapshot,
    propsFor: propsFor,
    blank: blank,
    isEmpty: isEmpty,
    hasContent: hasContent,
    draftDue: draftDue,
    sortNotes: sortNotes,
    agoLabel: agoLabel,
    dateStamp: dateStamp,
    SORTS: SORTS,
    createdMs: createdMs,
    reorderPlan: reorderPlan,
    clampPct: clampPct,
    isDone: isDone,
    matches: matches,
    resolve: resolve,
  };
})(typeof window !== 'undefined' ? window : globalThis);
