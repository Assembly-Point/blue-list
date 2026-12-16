'use strict';
const test = require('node:test');
const assert = require('node:assert');

function fresh() {
  const store = {};
  global.sessionStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  delete require.cache[require.resolve('../components/shared/search-scope.js')];
  return { scope: require('../components/shared/search-scope.js'), store };
}

test('the text is kept for the next page of the tab and cleared when emptied', () => {
  const a = fresh();
  a.scope.set('plantes');
  const key = a.scope.KEY;
  delete require.cache[require.resolve('../components/shared/search-scope.js')];
  const next = require('../components/shared/search-scope.js'); // a new page loads the script again
  assert.strictEqual(next.get(), 'plantes');
  next.set('');
  assert.strictEqual(a.store[key], undefined);
});

test('listeners hear a change except from the box that typed it', () => {
  const { scope } = fresh();
  const heard = [];
  const off = scope.subscribe((text, source) => heard.push([text, source]));
  scope.set('a', 'top');
  scope.set('a', 'top');
  scope.set('ab', 'table');
  off();
  scope.set('abc', 'x');
  assert.deepStrictEqual(heard, [['a', 'top'], ['ab', 'table']]);
});

test('bind mirrors the shared text and applies changes made elsewhere', () => {
  const { scope } = fresh();
  scope.set('bleu', 'top');
  const handlers = {};
  const input = { value: '', isConnected: true, addEventListener: (e, fn) => { handlers[e] = fn; }, removeEventListener() {} };
  const applied = [];
  scope.bind(input, (q) => applied.push(q));
  assert.strictEqual(input.value, 'bleu');
  scope.set('rouge', 'top');
  assert.deepStrictEqual([input.value, applied], ['rouge', ['rouge']]);
  input.value = 'vert';
  handlers.input();
  assert.strictEqual(scope.get(), 'vert');
  assert.deepStrictEqual(applied, ['rouge']); // the box that typed is not told its own change
});
