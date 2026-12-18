/* Logotype downloads: PNGs drawn in the browser from the wordmark (nothing binary is stored).
   Same artwork as assets/logotype.svg: "Blue" in blue, "List" in navy, Montserrat 700, on a 270 x 90 box. */
(function () {
  var W = 270, H = 90, OUT = 1200; // artwork box, PNG width in pixels
  async function render(mode) {
    try { await document.fonts.load('700 60px Montserrat'); } catch (e) { /* system face */ }
    var s = OUT / W, pad = mode === 'background' ? Math.round(OUT * 0.08) : 0;
    var c = document.createElement('canvas');
    c.width = Math.round(W * s) + pad * 2; c.height = Math.round(H * s) + pad * 2;
    var ctx = c.getContext('2d');
    if (mode === 'background') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.font = '700 ' + 60 * s + 'px Montserrat, "Segoe UI", sans-serif';
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (-0.01 * 60 * s) + 'px';
    var blue = 'Blue', x = pad + 6 * s, y = pad + 66 * s;
    ctx.fillStyle = '#2563EB'; ctx.fillText(blue, x, y);
    ctx.fillStyle = '#0F172A'; ctx.fillText(' List', x + ctx.measureText(blue).width, y);
    return new Promise(function (r) { c.toBlob(r, 'image/png'); });
  }
  document.querySelectorAll('[data-logotype]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      var mode = btn.getAttribute('data-logotype');
      btn.disabled = true;
      try {
        var url = URL.createObjectURL(await render(mode));
        var a = document.createElement('a');
        a.href = url; a.download = 'blue-list-logotype-' + mode + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      } finally { btn.disabled = false; }
    });
  });
})();
