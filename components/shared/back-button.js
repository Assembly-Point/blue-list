/*
 * Role: the return arrow at the top left of a fullscreen page (the task page in the app). Goes back in history,
 * or to the Dashboard when the page was opened directly. Not shown inside Trello, whose modal has its own close.
 * Exposes window.BackButton.mount(). Needs vvd-icons.generated.js for the arrow.
 */
(function (global) {
  'use strict';

  function mount(opts) {
    var doc = global.document;
    if (!doc || !doc.body || global.parent !== global || doc.querySelector('.bb-back')) return null;
    var b = doc.createElement('button');
    b.type = 'button';
    b.className = 'bb-back';
    b.setAttribute('aria-label', 'Retour');
    b.title = 'Retour';
    var I = global.VvdIcons;
    b.innerHTML = I && I.svg ? I.svg('arrow-left') : '<i class="ti ti-arrow-left"></i>';
    b.addEventListener('click', function () {
      if (global.history.length > 1) global.history.back();
      else global.location.href = (opts && opts.fallback) || './dashboard.html';
    });
    doc.body.appendChild(b);
    return b;
  }

  global.BackButton = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
