/*
 * Role: the one task editor every page shows in its right panel (the Triage pane of the Dashboard, without its
 * decision bar). Mindmap and Documents call TaskPanel.fill(target, opts); the editing itself is TriageUI.detail,
 * so a card looks and behaves the same everywhere: title, note, Impact, Urgence, Priorité, Estimation, Jour prévu,
 * Avancement, Sous-tâches, Personnes, Lieux, Étiquettes, Projet.
 * This file is the host TriageUI.detail needs when no Dashboard is running: it loads the board once (DashboardTrello),
 * queues the writes of a card one after the other, and tells the page through `onChange` that something was saved.
 *
 *   TaskPanel.fill(target, { t, cardId, container?, onChange(row), onToast?(msg, kind) }) -> { update(cardId), destroy() }
 *     container: the element that gets the class `tkp-wide` when the user widens the panel; key: where that choice is remembered (one per page).
 *
 * Needs: dashboard-model, dashboard-trello, triage-ui (+ triage-ui.css, task-panel.css) and the shared editors
 * (CardFields, CardEntities, LinearPick, TaskFocus, ContextMenu). Exposes window.TaskPanel.
 */
(function (global) {
  'use strict';

  var WIDE_KEY = 'tp-task-panel-wide:';
  var ESTIMATES = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 0];
  var DM = function () { return global.DashboardModel; };
  var DT = function () { return global.DashboardTrello; };
  var WO = function () { return global.WorkOS; };
  var cache = null; // { at, promise }: the board is read once for every panel of the page

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  function loadAll(t, fresh) {
    if (!fresh && cache && Date.now() - cache.at < 15000) return cache.promise;
    var goals = global.MindmapGoalsTrello && typeof global.MindmapGoalsTrello.load === 'function'
      ? global.MindmapGoalsTrello.load(t).catch(function () { return { nodes: [], links: [] }; })
      : Promise.resolve({ nodes: [], links: [] });
    var board = DT().load(t);
    var p = Promise.all([board, goals]).then(function (r) { return { lists: r[0].lists, rows: r[0].rows, goals: r[1] || { nodes: [], links: [] } }; });
    cache = { at: Date.now(), promise: p, board: board, goals: goals };
    p.catch(function () { if (cache && cache.promise === p) cache = null; });
    return p;
  }

  function reasonOf(err) {
    var r = err && (err.reason || err.message);
    if (r === 'not-authorized' || r === 'no-token' || r === 'auth-failed') return 'Autorisez Trello (REST) pour enregistrer : ouvrez le Kanban ou le Tableau une fois.';
    return 'Erreur : ' + (r || 'inconnue');
  }

  function dayLabel(iso, today) {
    if (!iso) return '';
    if (iso === today) return 'Aujourd’hui';
    if (iso === DM().addDays(today, 1)) return 'Demain';
    return global.TableModel && global.TableModel.formatDay ? global.TableModel.formatDay(iso) : iso;
  }

  function dayIcon(iso, today) {
    var days = Math.round((new Date(iso + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
    var CM = global.ContextMenu;
    return CM && CM.dayIcon ? CM.dayIcon(days) : 'calendar-event';
  }

  function menuAt(anchor, items) {
    var CM = global.ContextMenu;
    if (!CM || typeof CM.show !== 'function' || !anchor) return;
    var r = anchor.getBoundingClientRect();
    CM.show({ clientX: r.left, clientY: r.bottom + 4 }, items);
  }

  function wide(container) { return !!container && container.classList.contains('tkp-wide'); }

  function fill(target, opts) {
    var t = opts.t;
    var cardId = opts.cardId;
    var dead = false;
    var data = null;
    var queues = {};
    var notes = {};
    var today = DM().isoOf(new Date());
    var statusEl = h('div', { class: 'tkp-status', role: 'status', 'aria-live': 'polite' });
    var timer = null;
    target.classList.add('tkp');
    if (opts.container) {
      try { opts.container.classList.toggle('tkp-wide', global.localStorage.getItem(WIDE_KEY + (opts.key || '')) === '1'); } catch (e) { /* storage off */ }
    }

    function say(msg, kind) {
      clearTimeout(timer);
      // A failure is told by the shared error panel (cause, fix, copy, ignore), not by a line of status text.
      if (msg && kind === 'error' && global.TpErrors) { global.TpErrors.notify(msg); msg = ''; kind = ''; }
      statusEl.className = 'tkp-status' + (kind ? ' is-' + kind : '');
      statusEl.textContent = msg || '';
      if (msg && kind !== 'error') timer = setTimeout(function () { say('', ''); }, 2500);
      if (opts.onToast && msg) opts.onToast(msg, kind);
    }
    function row() { return data ? data.rows.filter(function (r) { return r.id === cardId; })[0] || null : null; }
    function projects() { return WO() && data ? WO().projectChain(data.goals, data.rows, [], []) : []; }
    var loader = null;
    function plural(n, word) { return n + ' ' + word + (n > 1 ? 's' : ''); }
    function loading() {
      if (!loader && global.Skeleton) {
        loader = global.Skeleton.task({ steps: [
          { id: 'board', label: 'Lecture des listes et des cartes du tableau' },
          { id: 'goals', label: 'Lecture des objectifs et des projets' },
        ] });
      }
      return loader ? loader.el : h('div', { class: 'tkp-empty', text: 'Chargement…' });
    }
    function watch(l) {
      if (!l || !cache) return;
      cache.board.then(function (b) { l.done('board', plural(b.lists.length, 'liste') + ', ' + plural(b.rows.length, 'carte')); }, function (err) { l.fail('board', reasonOf(err)); });
      cache.goals.then(function (g) { l.done('goals', plural(((g && g.nodes) || []).length, 'élément')); });
    }
    function paint() {
      if (dead) return;
      var r = row();
      var keep = target.scrollTop;
      target.textContent = '';
      target.appendChild(statusEl);
      if (!data) target.appendChild(loading());
      else if (!r) target.appendChild(h('div', { class: 'tkp-empty', text: 'Carte introuvable (archivée ou supprimée).' }));
      else target.appendChild(global.TriageUI.detail(r, host));
      target.scrollTop = keep;
    }
    function reload() {
      return loadAll(t, true).then(function (d) {
        data = d;
        var a = document.activeElement;
        if (!(a && target.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) paint();
      }, function () {});
    }
    function changed(r) {
      cache = null;
      if (opts.onChange) opts.onChange(r);
    }
    function save(r, factory, o) {
      o = o || {};
      var prev = queues[r.id] || Promise.resolve();
      var run = prev.then(factory, factory);
      queues[r.id] = run.then(function () {}, function () {});
      return run.then(function (res) {
        if (typeof o.then === 'function') { try { o.then(res); } catch (e) { /* a view hook must not fail the write */ } }
        say(o.ok || 'Enregistré', 'ok');
        changed(r);
        return res;
      }, function (err) {
        say(reasonOf(err), 'error');
        reload();
      });
    }
    function setEstimate(r, m) {
      r.estimate = m;
      save(r, function () { return DT().saveEstimate(t, r.id, m); });
      paint();
    }
    function plan(r, iso, vague, time, endTime) {
      var hhmm = vague ? '' : (time || '');
      var until = vague ? '' : (endTime || hhmm);
      r.dueVague = vague || '';
      r.dueMode = vague ? 'vague' : (iso ? 'precise' : '');
      r.start = vague ? '' : iso;
      r.due = vague ? '' : iso;
      r.startTime = hhmm;
      r.dueTime = until;
      save(r, function () { return DT().planAt ? DT().planAt(t, r.id, iso, vague || '', hhmm, until) : DT().planDay(t, r.id, iso); });
      paint();
    }
    function setProgress(r, pct) {
      var CT = global.CompletionTrello;
      if (!CT || typeof CT.getCardCompletionById !== 'function') return say('Éditeur de progrès indisponible', 'error');
      r.progress = pct;
      if (Array.isArray(r.items) && r.items.length && CT.applyMasterProgress) r.items = CT.applyMasterProgress(r.items, pct);
      paint();
      var wasDone = !!r.dueDone || r.statutKey === 'completed';
      save(r, function () {
        var write = typeof CT.saveProgressTree === 'function'
          ? CT.saveProgressTree(t, [r], pct)
          : CT.getCardCompletionById(t, r.id).then(function (d) {
              d = CT.normalizeCompletionData(d || { items: [] });
              var next = d.items && d.items.length ? Object.assign({}, d, { items: CT.applyMasterProgress(d.items, pct) }) : Object.assign({}, d, { progress: pct });
              return CT.saveCardCompletionById(t, r.id, CT.normalizeCompletionData(next)).then(function () { return [r.id]; });
            });
        return write.then(function (ids) {
          if (pct < 100) return null;
          var chain = Promise.resolve();
          (ids || [r.id]).forEach(function (id) {
            if (id === r.id && wasDone) return;
            chain = chain.then(function () { return DT().complete(t, { id: id }, data.lists, true); });
          });
          return chain;
        });
      }, { ok: pct >= 100 ? '« ' + r.name + ' » terminée' : 'Enregistré', then: function () { if (pct >= 100) r.dueDone = true; } });
    }
    function editSub(r, itemId, apply, after) {
      var CT = global.CompletionTrello;
      if (!CT) return say('Éditeur indisponible', 'error');
      var local = apply({ items: r.items || [] });
      r.items = local.items;
      after(CT, local);
      paint();
      save(r, function () {
        return CT.getCardCompletionById(t, r.id).then(function (d) { return CT.saveCardCompletionById(t, r.id, apply(d || { items: [] })); });
      });
    }
    function setProject(r, projectId) {
      var GG = global.MindmapGoalsTrello;
      if (!WO() || !WO().withTaskProject || !GG || typeof GG.save !== 'function') return say('Projets indisponibles ici.', 'error');
      var next = WO().withTaskProject(data.goals, r.id, projectId);
      data.goals = next;
      paint();
      GG.save(t, next).then(function (saved) { data.goals = saved || next; changed(r); paint(); }, function (err) { say(reasonOf(err), 'error'); reload(); });
    }
    function attachNote(id, file) {
      var docs = global.DocsTrello;
      if (!docs || typeof docs.uploadCover !== 'function') return Promise.reject(new Error('Image non ajoutée'));
      var kind = String(file && file.type || '').toLowerCase();
      var ext = kind === 'image/png' ? 'png' : kind === 'image/webp' ? 'webp' : kind === 'image/gif' ? 'gif' : 'jpg';
      return docs.uploadCover(t, id, file, ext, 'note').then(function (c) {
        if (!c || !c.c || !c.a || !c.n) throw new Error('upload-failed');
        (notes[id] || (notes[id] = [])).push({ src: 'upload:' + c.c + '/' + c.a + '/' + c.n, alt: global.TriageUI.imageAlt ? global.TriageUI.imageAlt(file) : '' });
      });
    }

    var host = {
      t: t,
      today: today,
      noDecide: true,
      expand: opts.container ? {
        on: function () { return wide(opts.container); },
        toggle: function () {
          var on = !wide(opts.container);
          opts.container.classList.toggle('tkp-wide', on);
          if (global.PanelResize && global.PanelResize.release) global.PanelResize.release(opts.container);
          try { global.localStorage.setItem(WIDE_KEY + (opts.key || ''), on ? '1' : '0'); } catch (e) { /* storage off */ }
        },
      } : null,
      save: save,
      perform: function () {},
      refreshRow: function () {},
      hintOf: function () { return ''; },
      openCard: function (r) {
        if (!r || !global.TaskFocus) return;
        global.TaskFocus.open({ t: t, cardId: r.id, name: r.name || '', onChange: function () { changed(r); reload(); }, onToast: function (m, k) { say(m || '', k === 'error' ? 'error' : 'ok'); } });
      },
      cardMenu: function (r, anchor) {
        menuAt(anchor, [
          { id: 'open-card', label: 'Ouvrir la carte', icon: 'external-link', action: function () { host.openCard(r); } },
          { id: 'open-trello', label: 'Ouvrir dans Trello', icon: 'brand-trello', disabled: !r.link, action: function () { global.open(r.link, '_blank', 'noopener'); } },
          { id: 'copy-link', label: 'Copier le lien', icon: 'link', disabled: !r.link, action: function () {
            var clip = global.navigator && global.navigator.clipboard;
            if (clip && clip.writeText) clip.writeText(r.link).then(function () { say('Lien copié', 'ok'); }, function () {});
          } },
        ]);
      },
      openEditor: function (r, kind, anchor) {
        if (!global.CardFields || !anchor) return;
        global.CardFields.open(kind, {
          t: t, cardId: r.id, cardName: r.name, anchor: anchor,
          onSaved: function () { say('Enregistré', 'ok'); },
          onError: function (m) { say(m, 'error'); },
          onClose: function (c) { if (c) { changed(r); reload(); } },
        });
      },
      openEntities: function (r, kind, anchor) {
        if (!global.CardEntities) return say('Éditeur indisponible', 'error');
        global.CardEntities.open(kind, {
          t: t, rec: r, anchor: anchor,
          onSaved: function () { say('Enregistré', 'ok'); },
          onError: function (m) { say(m, 'error'); },
          onClose: function (c) { if (c) { changed(r); reload(); } },
        });
      },
      projectOf: function (r) {
        var p = WO() && WO().projectOf ? WO().projectOf(data.goals, r.id) : null;
        return p ? { text: p.name, title: p.name, glyph: (p.icon && p.icon.i) || '' } : null;
      },
      pickProject: function (r, anchor) {
        var list = projects().sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'fr', { sensitivity: 'base' }); });
        if (!list.length) return say('Aucun projet pour l’instant : créez-en un dans la Mindmap.', '');
        if (!global.LinearPick) return;
        var cur = WO().projectOf(data.goals, r.id);
        var items = list.map(function (p) { return { id: p.id, label: p.name + (p.outcome ? ' · ' + p.outcome : ''), icon: (p.icon && p.icon.i) || 'stack-2' }; });
        if (cur) items.unshift({ id: '', label: 'Aucun projet', icon: 'circle-x' });
        global.LinearPick.open({ anchor: anchor, placeholder: 'Choisir un projet…', digits: false, current: cur ? cur.id : '', items: items, onPick: function (it) { setProject(r, it.id || null); } });
      },
      estimateMenu: function (r, anchor) {
        menuAt(anchor, ESTIMATES.map(function (m) {
          return { id: 'est:' + m, label: m ? DM().formatMinutes(m) : 'Non estimée', icon: m ? global.CardFields.estimateIcon(m) : 'clock-off', checked: (r.estimate || 0) === m, action: function () { setEstimate(r, m); } };
        }));
      },
      plan: function (r, iso, vague, time, endTime) { plan(r, iso, vague, time, endTime); },
      setProgress: setProgress,
      toggleSub: function (r, itemId, done) {
        var CT = global.CompletionTrello;
        if (!CT || !CT.applyItemProgress) return say('Éditeur de progrès indisponible', 'error');
        editSub(r, itemId, function (d) { return CT.applyItemProgress(d, itemId, done ? 100 : 0); }, function (c, local) {
          if (c.computeCardProgress) r.progress = Math.round(c.computeCardProgress(local).percent);
        });
      },
      subEstimateMenu: function (r, item, anchor, onDone) {
        var CT = global.CompletionTrello;
        if (!CT || !CT.applyItemEstimate) return;
        menuAt(anchor, ESTIMATES.map(function (m) {
          return { id: 'est:' + m, label: m ? DM().formatMinutes(m) : 'Non estimée', icon: m ? global.CardFields.estimateIcon(m) : 'clock-off', checked: (item.estimatedMinutes || 0) === m, action: function () {
            editSub(r, item.id, function (d) { return CT.applyItemEstimate(d, item.id, m || null, { lock: true }); }, function (c, local) {
              if (c.computeEstimatedTotal) r.estimate = c.computeEstimatedTotal(local) || 0;
            });
            if (onDone) onDone();
          } };
        }));
      },
      addSub: function (id, parentId, text) {
        var r = row();
        var CT = global.CompletionTrello;
        if (!r || !CT || !DT().addSubtask) return;
        var local = parentId ? CT.addChecklistItem({ items: r.items || [] }, parentId, text) : CT.addLocalItem({ items: r.items || [] }, text);
        if (!local || !local.item) return say('Sous-tâche non ajoutée', 'error');
        r.items = local.data.items;
        paint();
        save(r, function () { return DT().addSubtask(t, r.id, parentId, text); }, { ok: 'Sous-tâche ajoutée' });
      },
      dayLabel: function (iso) { return dayLabel(iso, today); },
      dayText: function (r) { return r.dueVague ? String(r.dueVague).replace(/-/g, ' ') : dayLabel(DM().plannedDay(r), today); },
      dayIcon: function (r) { return r.dueVague ? 'calendar-time' : dayIcon(DM().plannedDay(r), today); },
      shots: function (r) { return (notes[r && r.id] || []).slice(); },
      loadImages: function (r, cb) {
        if (notes[r.id]) return cb(notes[r.id].slice());
        var docs = global.DocsTrello;
        if (!docs || typeof docs.listNoteImages !== 'function') return cb([]);
        docs.listNoteImages(t, r.id).then(function (rows) { notes[r.id] = rows || []; cb(notes[r.id].slice()); }, function () { cb([]); });
      },
      resolveImage: function (src) {
        if (!src || src.indexOf('upload:') !== 0) return Promise.resolve(src || '');
        var p = src.slice(7).split('/');
        var docs = global.DocsTrello;
        if (p.length !== 3 || !docs || typeof docs.coverBlobUrl !== 'function') return Promise.resolve('');
        return docs.coverBlobUrl(t, { k: 'upload', c: p[0], a: p[1], n: p[2] });
      },
      imageError: function (m) { say(m, 'error'); },
      pasteImages: function (r, files) {
        say('Image…', 'busy');
        var seq = Promise.resolve();
        (files || []).forEach(function (f) { seq = seq.then(function () { return attachNote(r.id, f); }); });
        return seq.then(function () { say('Image ajoutée', 'ok'); paint(); }, function (err) { say(reasonOf(err), 'error'); throw err; });
      },
    };

    paint();
    var first = loadAll(t, false);
    watch(loader);
    first.then(function (d) { data = d; paint(); }, function (err) { data = { rows: [], lists: [], goals: { nodes: [], links: [] } }; paint(); say(reasonOf(err), 'error'); });

    return {
      update: function (id) { if (id === cardId) return; cardId = id; paint(); },
      destroy: function () { dead = true; clearTimeout(timer); },
    };
  }

  global.TaskPanel = { fill: fill, invalidate: function () { cache = null; } };
})(typeof window !== 'undefined' ? window : this);
