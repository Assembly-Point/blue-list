/*
 * Role: a text input turned into removable tags with suggestions (the role in Onboarding and Paramètres).
 * The input stays the source of truth: its value is the tags joined by ", ", and it fires `change` on every edit.
 *
 *   var box = TagField.attach(input, { suggestions: TagField.ROLES, label: 'Rôle' })
 *   input.value = 'A, B'; box.refresh();   // after a programmatic write
 */
(function (global) {
  'use strict';

  var ROLES = [
    'Programmeur', 'Designer', 'Chef de projet', 'Gestionnaire', 'Entrepreneur', 'Étudiant', 'Enseignant',
    'Consultant', 'Marketing', 'Ventes', 'Comptable', 'Adjoint administratif', 'Rédacteur', 'Parent'
  ];
  var MAX_TAG = 40;
  var MAX_TAGS = 8;

  function parse(value) {
    var seen = {};
    return String(value || '').split(',').map(function (s) { return s.trim().slice(0, MAX_TAG); }).filter(function (s) {
      var key = s.toLowerCase();
      if (!s || seen[key]) return false;
      seen[key] = true;
      return true;
    }).slice(0, MAX_TAGS);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  /** A button that keeps the focus (and the typed text) in the entry. */
  function button(cls, text, onClick) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    b.addEventListener('click', onClick);
    return b;
  }

  function attach(input, options) {
    var opts = options || {};
    var suggestions = opts.suggestions || [];
    var tags = parse(input.value);
    var root = el('div', 'tag-field');
    var line = el('div', 'tag-line');
    var chips = el('span', 'tag-chips');
    var entry = el('input', 'tag-entry');
    var picks = el('div', 'tag-picks');
    entry.type = 'text';
    entry.maxLength = MAX_TAG;
    entry.setAttribute('aria-label', opts.label || 'Étiquette');
    picks.setAttribute('role', 'group');
    picks.setAttribute('aria-label', 'Suggestions');
    var clear = button('tag-clear', 'Effacer', function () { set([]); entry.value = ''; entry.focus(); });
    line.append(chips, entry, clear);

    function has(tag) {
      return tags.some(function (x) { return x.toLowerCase() === tag.toLowerCase(); });
    }

    function paintPicks() {
      var typed = entry.value.trim().toLowerCase();
      picks.replaceChildren();
      if (tags.length >= MAX_TAGS) return;
      suggestions.forEach(function (s) {
        if (has(s) || (typed && s.toLowerCase().indexOf(typed) < 0)) return;
        picks.appendChild(button('tag-pick', s, function () { entry.value = ''; set(tags.concat(s)); }));
      });
    }

    function paint() {
      chips.replaceChildren();
      tags.forEach(function (tag) {
        var chip = el('span', 'tag-chip');
        var x = button('tag-x', '', function () { set(tags.filter(function (y) { return y !== tag; })); });
        x.setAttribute('aria-label', 'Retirer ' + tag);
        var icon = el('i', 'ti ti-x');
        icon.setAttribute('aria-hidden', 'true');
        x.appendChild(icon);
        chip.append(el('span', '', tag), x);
        chips.appendChild(chip);
      });
      entry.placeholder = tags.length ? '' : 'Ajouter un rôle…';
      clear.hidden = !tags.length;
      paintPicks();
    }

    function set(next) {
      tags = parse(next.join(','));
      input.value = tags.join(', ');
      paint();
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function commit() {
      var typed = entry.value;
      if (!typed.trim()) return;
      entry.value = '';
      set(tags.concat(typed.split(',')));
    }

    entry.addEventListener('input', function (e) {
      e.stopPropagation();
      if (entry.value.indexOf(',') >= 0) commit();
      else paintPicks();
    });
    entry.addEventListener('change', function (e) { e.stopPropagation(); });
    entry.addEventListener('blur', commit);
    entry.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && entry.value.trim()) {
        e.preventDefault();
        e.stopPropagation();
        commit();
      } else if (e.key === 'Backspace' && !entry.value && tags.length) {
        set(tags.slice(0, -1));
      } else if (e.key === 'Escape') {
        entry.value = '';
        paintPicks();
      }
    });
    line.addEventListener('click', function (e) { if (e.target === line || e.target === chips) entry.focus(); });

    input.type = 'hidden';
    if (input.parentNode) input.parentNode.insertBefore(root, input);
    root.append(input, line, picks);
    paint();

    return {
      el: root,
      refresh: function () { tags = parse(input.value); entry.value = ''; paint(); }
    };
  }

  global.TagField = { attach: attach, parse: parse, ROLES: ROLES };
})(typeof window !== 'undefined' ? window : globalThis);
