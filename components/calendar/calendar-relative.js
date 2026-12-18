/*
 * Role: shows a native date or time field in words when it is close: "Aujourd’hui" for today's date,
 * "dans 25 min" / "il y a 10 min" for a time less than an hour away. Focus shows the real value.
 */
(function (global) {
  'use strict';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  function dayText(day, now) {
    return day === dayOf(now) ? 'Aujourd’hui' : '';
  }

  function timeText(day, time, now) {
    if (!day || !time) return '';
    var current = new Date(now.getTime());
    current.setSeconds(0, 0);
    var min = Math.round((new Date(day + 'T' + time) - current) / 60000);
    if (!(Math.abs(min) < 60)) return '';
    if (!min) return 'Maintenant';
    return min > 0 ? 'dans ' + min + ' min' : 'il y a ' + -min + ' min';
  }

  /** Puts `input` in a wrapper that writes text() over it; returns the wrapper and a repaint function. */
  function wrap(input, text) {
    var box = document.createElement('span');
    var over = document.createElement('span');
    box.className = 'cal-rel';
    over.className = 'cal-rel-text';
    over.setAttribute('aria-hidden', 'true');
    box.appendChild(input);
    box.appendChild(over);
    function paint() {
      over.textContent = text();
      box.classList.toggle('is-rel', !!over.textContent);
      input.title = over.textContent ? input.value : '';
    }
    input.addEventListener('input', paint);
    input.addEventListener('change', paint);
    return { el: box, paint: paint };
  }

  global.CalendarRelative = { dayText: dayText, timeText: timeText, wrap: wrap };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.CalendarRelative;
})(typeof window !== 'undefined' ? window : globalThis);
