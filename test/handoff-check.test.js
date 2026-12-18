const test = require('node:test');
const assert = require('node:assert');

test('unpushed changes need a handoff note', async () => {
  const { missingHandoff } = await import('../scripts/handoff-check.mjs');
  assert.equal(missingHandoff(['app.js']), true);
  assert.equal(missingHandoff(['app.js', 'handoffs/LOG.md']), false);
  assert.equal(missingHandoff([]), false);
});
