/* Animated badges on the brand page: each <button data-badge> holds an <img> of an animated SVG
   (assets/badges/*.svg, the one source of the artwork). The file is inlined so the animation can be
   replayed on hover, focus or click; it always ends on the resting badge. */
(function () {
  document.querySelectorAll('[data-badge]').forEach(function (button) {
    var img = button.querySelector('img');
    if (!img || !window.fetch) return;
    fetch(img.getAttribute('src')).then(function (res) { return res.ok ? res.text() : ''; }).then(function (text) {
      var svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
      if (!svg || svg.nodeName !== 'svg') return;
      svg = document.importNode(svg, true);
      svg.setAttribute('aria-hidden', 'true');
      button.replaceChild(svg, img);
      var busy = false;
      function replay() {
        if (busy) return;
        busy = true;
        // A fresh copy restarts the CSS animation inside the SVG.
        var next = svg.cloneNode(true);
        button.replaceChild(next, svg);
        svg = next;
        setTimeout(function () { busy = false; }, 3400);
      }
      button.addEventListener('pointerenter', replay);
      button.addEventListener('focus', replay);
      button.addEventListener('click', replay);
    }).catch(function () { /* the <img> stays and plays once */ });
  });
})();
