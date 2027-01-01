const test = require('node:test');
const assert = require('node:assert/strict');

test('Back closes the newest layer, and a refused close keeps it', async () => {
  const { pushLayer, closeTopLayer } = await import('../src/mobile/back.js');
  const closed = [];
  const removeSheet = pushLayer(() => { closed.push('sheet'); });
  pushLayer(() => { closed.push('menu'); })();
  assert.equal(closeTopLayer(), true);
  assert.equal(closeTopLayer(), true);
  assert.deepEqual(closed, ['sheet', 'sheet']);
  removeSheet();
  assert.equal(closeTopLayer(), false);
});
