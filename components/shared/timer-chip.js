/*
 * Role: the one "Minuteur" chip every view draws on a card (Table column, Kanban tile, Gantt row, Mindmap node,
 * Documents). It shows the live state of the card's timer (Timers) and opens the shared popover (CardFields kind
 * 'timer': start, pause, add time, stop) on click. All timing logic stays in Timers; this file only draws.
 *
 *   TimerChip.create({ t, cardId, cardName, open(anchor) }) -> <button class="tchip is-idle|is-running|is-paused|is-finished">
 *     open: optional, replaces the default CardFields.open so a view can refresh itself when the timer changes.
 *   TimerChip.label(timer, now) -> { state, text }   (pure, for tests)
 *
 * One 1 s ticker for the whole page repaints every connected chip; 'timers-changed' repaints at once.
 */
(function (global) {
  'use strict';

  var ICON = { idle: 'player-play', running: 'alarm', paused: 'player-pause', finished: 'bell-ringing' };
  var chips = [];
  var iv = null;

  /** State and text of a card's timer: nothing yet -> idle, "12:05" while running or paused, "Terminé" at the end. */
  function label(timer, now) {
    var TM = global.Timers;
    if (!timer || !TM) return { state: 'idle', text: 'Minuteur' };
    var state = TM.stateOf(timer, now);
    if (state === 'finished') return { state: state, text: 'Terminé' };
    return { state: state, text: TM.formatClock(TM.remainingMs(timer, now)) };
  }

  function title(state) {
    return {
      idle: 'Démarrer un minuteur',
      running: 'Minuteur en cours · cliquer pour mettre en pause ou arrêter',
      paused: 'Minuteur en pause · cliquer pour reprendre ou arrêter',
      finished: 'Minuteur terminé · cliquer pour ajouter du temps',
    }[state];
  }

  function paint(entry) {
    var TM = global.Timers;
    var l = label(TM ? TM.forCard(entry.opts.cardId) : null);
    var n = entry.node;
    if (entry.state !== l.state) {
      entry.state = l.state;
      n.className = 'tchip is-' + l.state;
      n.title = title(l.state);
      entry.icon.className = 'ti ti-' + ICON[l.state];
    }
    if (entry.text !== l.text) {
      entry.text = l.text;
      entry.label.textContent = l.text;
    }
  }

  function sweep() {
    chips = chips.filter(function (e) { return e.node.isConnected; });
    chips.forEach(paint);
    if (!chips.length && iv) {
      clearInterval(iv);
      iv = null;
    }
  }

  function ensureTicker() {
    if (iv) return;
    iv = setInterval(sweep, 1000);
    if (global.addEventListener) global.addEventListener('timers-changed', sweep);
  }

  function create(opts) {
    var doc = global.document;
    var node = doc.createElement('button');
    var icon = doc.createElement('i');
    var text = doc.createElement('span');
    node.type = 'button';
    icon.setAttribute('aria-hidden', 'true');
    text.className = 'tchip-t';
    node.appendChild(icon);
    node.appendChild(text);
    var entry = { node: node, icon: icon, label: text, opts: opts, state: '', text: null };
    node.addEventListener('click', function (e) {
      e.stopPropagation();
      if (typeof opts.open === 'function') return opts.open(node);
      if (global.CardFields) global.CardFields.open('timer', { t: opts.t, cardId: opts.cardId, cardName: opts.cardName, anchor: node });
    });
    // A double click on a row must not start renaming it.
    node.addEventListener('dblclick', function (e) { e.stopPropagation(); });
    paint(entry);
    chips.push(entry);
    ensureTicker();
    return node;
  }

  global.TimerChip = { create: create, label: label };
})(typeof window !== 'undefined' ? window : this);
