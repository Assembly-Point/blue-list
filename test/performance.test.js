const test = require('node:test');
const assert = require('node:assert');
const { PerformanceUI: UI } = require('../components/performance/performance-ui.js');


const entries = {
  navigation: [{ startTime: 0, responseStart: 100, responseEnd: 150, domContentLoadedEventEnd: 900, loadEventEnd: 1000 }],
  paint: [],
  resource: [
    { name: 'https://x.test/a.js?v=1', initiatorType: 'script', transferSize: 2000, startTime: 10, duration: 40 },
    { name: 'https://x.test/b.css', initiatorType: 'link', transferSize: 0, startTime: 20, duration: 90 },
  ],
};

test('measure splits the load into phases and groups files by type', () => {
  const m = UI.measure({ getEntriesByType: (t) => entries[t] });
  assert.deepStrictEqual(m.phases.map((p) => p.duration), [100, 50, 750, 100]);
  assert.deepStrictEqual(m.types.map((t) => t.type).sort(), ['script', 'style']);
  assert.strictEqual(m.cached, 1);
  assert.strictEqual(m.fcp, null);
});

test('sortFiles orders by the asked column and direction', () => {
  const { files } = UI.measure({ getEntriesByType: (t) => entries[t] });
  assert.deepStrictEqual(UI.sortFiles(files, 'duration', 'desc').map((f) => f.name), ['b.css', 'a.js']);
  assert.deepStrictEqual(UI.sortFiles(files, 'name', 'asc').map((f) => f.name), ['a.js', 'b.css']);
});

test('rate compares a timing with its limits', () => {
  assert.deepStrictEqual([UI.rate('load', 1000), UI.rate('load', 3000), UI.rate('load', 5000), UI.rate('load', null)], ['good', 'mid', 'slow', '']);
});
