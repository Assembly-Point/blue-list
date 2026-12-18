const test = require('node:test');
const assert = require('node:assert');

const memory = () => {
  const items = {};
  return { getItem: (k) => (k in items ? items[k] : null), setItem: (k, v) => { items[k] = v; } };
};
const call = async (demoFetch, store, path, init) => {
  const res = await demoFetch(store, new Request('https://bluelist.io/demo/api/' + path, init), '/demo/api/');
  return res.json();
};

test('the demo keeps cards and plugin data in the tab, and reads them back', async () => {
  const { createDemoStore, demoFetch } = await import('../scripts/demo/store.mjs');
  const storage = memory();
  const store = createDemoStore(storage);
  const lists = await call(demoFetch, store, 'trello/1/boards/bdemo/lists');
  const card = await call(demoFetch, store, 'trello/1/cards?idList=' + lists[1].id + '&name=Essai', { method: 'POST' });
  await call(demoFetch, store, 'rpc', { method: 'POST', body: JSON.stringify({ method: 'set', args: ['card', 'shared', 'k', 3], ctx: { card: card.id } }) });

  // Another page of the same tab (a modal) reads what the first one wrote.
  const other = createDemoStore(storage);
  const cards = await call(demoFetch, other, 'rpc', { method: 'POST', body: JSON.stringify({ method: 'cards', args: ['name'] }) });
  assert.deepStrictEqual(cards.result.map((c) => c.name), ['Essai']);
  const data = await call(demoFetch, other, 'data');
  assert.strictEqual(data.buckets['card:' + card.id + '|shared'].k, 3);
});
