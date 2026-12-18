/*
 * Role: the "Minuteur" section of a task card. One piece of UI for every place that shows a task (CardQuick, which
 * TaskFocus, the Kanban detail, Today and Documents mount, and the right-click "Minuteur…" popover).
 *
 *   TimerSection.mount(host, { t, cardId, cardName, onComplete(), onChange(), onError(err) }) -> { destroy() }
 *     onChange: the stored timer changed (the host may redraw its own chips)
 *     onComplete: marks the task completed (returns a Promise that rejects when the write fails); the timer is
 *                 cleared once it resolves.
 *
 * States: idle (play, quick durations, free field), running (countdown, bar, pause, add time, stop),
 * paused, finished ("Terminé": add time or "Marquer terminée"), and an error line when a save fails.
 * All timing logic is Timers (pure helpers, storage); this file only draws and wires it.
 */
(function (global) {
  'use strict';

  var LAST_KEY = 'bl-timer-minutes';
  var ADD = [5, 15];

  function el(tag, cls, attrs, kids) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }

  function ico(name) { return el('i', 'ti ti-' + name, { 'aria-hidden': 'true' }); }

  function lastMinutes() {
    try {
      var v = Number(global.localStorage.getItem(LAST_KEY));
      if (v > 0) return v;
    } catch (e) { /* storage off */ }
    return 15;
  }

  function rememberMinutes(m) {
    try { global.localStorage.setItem(LAST_KEY, String(m)); } catch (e) { /* storage off */ }
  }

  function mount(host, opts) {
    var TM = global.Timers;
    var root = el('div', 'tms');
    host.appendChild(root);
    if (!TM) {
      root.appendChild(el('div', 'tms-note', { text: 'Minuteur indisponible' }));
      return { destroy: function () { if (root.parentNode) root.parentNode.removeChild(root); } };
    }
    var t = opts.t;
    var alive = true;
    var busy = false;
    var selected = lastMinutes();
    var error = '';
    var shown = '';
    var clockEl = null;
    var fillEl = null;

    function rec() { return TM.forCard(opts.cardId); }

    function fail(err) {
      busy = false;
      error = 'Minuteur non enregistré, réessayez.';
      if (typeof opts.onError === 'function' && err) opts.onError(err);
      paint();
    }

    /** Runs a store write; the section repaints from what is really saved. */
    function act(write) {
      if (busy) return;
      busy = true;
      error = '';
      paint();
      Promise.resolve().then(write).then(function () {
        busy = false;
        paint();
        if (typeof opts.onChange === 'function') opts.onChange();
      }, fail);
    }

    function begin(minutes) {
      if (!minutes) return false;
      selected = minutes;
      rememberMinutes(minutes);
      TM.askPermission();
      act(function () { return TM.set(t, { id: opts.cardId, name: opts.cardName }, minutes); });
      return true;
    }

    function button(cls, icon, text, title, onclick) {
      var b = el('button', 'tms-btn ' + cls, { type: 'button', title: title || text || '' }, [icon ? ico(icon) : null, text ? el('span', null, { text: text }) : null]);
      if (busy) b.disabled = true;
      b.addEventListener('click', onclick);
      return b;
    }

    function addButtons() {
      return ADD.map(function (m) {
        return button('tms-add', '', '+' + m + ' min', 'Ajouter ' + m + ' minutes', function () {
          act(function () { return TM.extend(t, opts.cardId, m); });
        });
      });
    }

    function idleView() {
      var row = el('div', 'tms-row');
      var input = el('input', 'tms-input', { type: 'text', placeholder: '45 min', 'aria-label': 'Durée' });
      var chips = [];
      function mark() {
        chips.forEach(function (c) { c.node.classList.toggle('is-on', c.minutes === selected); });
      }
      var play = button('tms-play', 'player-play', '', 'Démarrer le minuteur', function () {
        if (!begin(selected)) input.classList.add('is-invalid');
      });
      row.appendChild(play);
      TM.PRESETS.forEach(function (p) {
        var node = el('button', 'tms-chip', { type: 'button', text: p[0], title: 'Choisir ' + p[0] });
        node.addEventListener('click', function () {
          selected = p[1];
          input.value = '';
          input.classList.remove('is-invalid');
          mark();
        });
        chips.push({ node: node, minutes: p[1] });
        row.appendChild(node);
      });
      input.addEventListener('input', function () {
        var m = TM.parseDuration(input.value);
        input.classList.toggle('is-invalid', !!input.value.trim() && !m);
        if (m) selected = m;
        mark();
      });
      input.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var m = TM.parseDuration(input.value) || (input.value.trim() ? null : selected);
        if (!begin(m)) input.classList.add('is-invalid');
      });
      if (busy) input.disabled = true;
      row.appendChild(input);
      mark();
      return [row];
    }

    function countdownView(x, paused) {
      clockEl = el('span', 'tms-clock', { text: TM.formatClock(TM.remainingMs(x)) });
      fillEl = el('i', null, { style: 'width:' + Math.round(TM.progressOf(x) * 100) + '%' });
      var top = el('div', 'tms-top', null, [clockEl, el('span', 'tms-state', { text: paused ? 'En pause' : 'Se termine à ' + TM.endLabel(x) })]);
      var bar = el('span', 'tms-bar', { role: 'progressbar', 'aria-label': 'Temps écoulé' }, [fillEl]);
      var actions = el('div', 'tms-actions');
      actions.appendChild(paused
        ? button('tms-pause is-paused', 'player-play', 'Reprendre', 'Reprendre', function () { act(function () { return TM.resume(t, opts.cardId); }); })
        : button('tms-pause', 'player-pause', 'Pause', 'Mettre en pause', function () { act(function () { return TM.pause(t, opts.cardId); }); }));
      addButtons().forEach(function (b) { actions.appendChild(b); });
      actions.appendChild(button('tms-stop', 'square', '', 'Arrêter le minuteur', function () { act(function () { return TM.cancel(t, opts.cardId); }); }));
      return [top, bar, actions];
    }

    function finishedView() {
      var actions = el('div', 'tms-actions');
      addButtons().forEach(function (b) { actions.appendChild(b); });
      actions.appendChild(button('tms-done', 'check', 'Marquer terminée', 'Marquer la tâche terminée', function () {
        if (typeof opts.onComplete !== 'function') return;
        act(function () {
          return Promise.resolve(opts.onComplete()).then(function () { return TM.cancel(t, opts.cardId); });
        });
      }));
      actions.appendChild(button('tms-stop', 'x', '', 'Effacer le minuteur', function () { act(function () { return TM.cancel(t, opts.cardId); }); }));
      return [el('div', 'tms-top', null, [el('span', 'tms-clock tms-clock--end', { text: 'Terminé' })]), actions];
    }

    function paint() {
      if (!alive) return;
      var x = rec();
      var st = x ? TM.stateOf(x) : 'idle';
      shown = st + (x ? x.id + (x.endsAt || '') : '');
      clockEl = null;
      fillEl = null;
      root.textContent = '';
      root.className = 'tms is-' + st + (busy ? ' is-busy' : '');
      var kids = st === 'idle' ? idleView() : st === 'finished' ? finishedView() : countdownView(x, st === 'paused');
      var head = el('div', 'tms-head', null, [ico('alarm'), el('span', null, { text: 'Minuteur' })]);
      root.appendChild(head);
      kids.forEach(function (k) { root.appendChild(k); });
      if (error) root.appendChild(el('div', 'tms-error', { role: 'alert', text: error }));
    }

    function sync() {
      if (!alive) return;
      var x = rec();
      var st = x ? TM.stateOf(x) : 'idle';
      var sig = st + (x ? x.id + (x.endsAt || '') : '');
      if (sig !== shown) return paint();
      if (clockEl && x) {
        clockEl.textContent = TM.formatClock(TM.remainingMs(x));
        if (fillEl) fillEl.style.width = Math.round(TM.progressOf(x) * 100) + '%';
      }
    }

    var iv = setInterval(function () {
      if (!root.isConnected) return destroy();
      sync();
    }, 1000);
    function onChanged() { if (!busy) sync(); }
    if (global.addEventListener) global.addEventListener('timers-changed', onChanged);

    function destroy() {
      if (!alive) return;
      alive = false;
      clearInterval(iv);
      if (global.removeEventListener) global.removeEventListener('timers-changed', onChanged);
      if (root.parentNode) root.parentNode.removeChild(root);
    }

    paint();
    // The first read of the store fills the cache; draw again once it is in.
    TM.list(t).then(function () { if (alive && !busy) sync(); }, function () { /* the idle view stays usable */ });

    return { destroy: destroy };
  }

  global.TimerSection = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
