'use strict';
// Every style, light and dark, keeps its text readable (WCAG ratios from the token values).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..', 'components', 'shared');
const css = ['themes.css', 'themes-skins.css'].map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');

const themes = {};
for (const [, id, mode, body] of css.matchAll(/:root\[data-theme='([a-z]+)'\]\[data-color-mode='(light|dark)'\]\s*\{([^}]*)\}/g)) {
  themes[id + ' ' + mode] = Object.fromEntries([...body.matchAll(/--tp-([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

function lum(tokens, name) {
  let v = tokens[name];
  const ref = /^var\(--tp-([a-z0-9-]+)\)$/.exec(v);
  if (ref) return lum(tokens, ref[1]);
  assert.match(v, /^#[0-9a-f]{6}$/i, name + ' must be a hex colour, got ' + v);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const PAIRS = [['text', 'bg', 4.5], ['text', 'surface', 4.5], ['text', 'surface-subtle', 4.5], ['text-subtle', 'surface', 4.5], ['text-muted', 'surface', 3], ['primary-text', 'primary', 4.5], ['danger-text', 'surface', 3]];

test('every style is readable in both modes', () => {
  assert.ok(Object.keys(themes).length >= 20);
  const bad = [];
  for (const [theme, tokens] of Object.entries(themes)) {
    for (const [fg, bg, min] of PAIRS) {
      const [a, b] = [lum(tokens, fg), lum(tokens, bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      if (ratio < min) bad.push(`${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
    }
  }

  assert.deepEqual(bad, []);
});
