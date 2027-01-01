const { test } = require('node:test');
const assert = require('node:assert/strict');
const heading = (id, text, level) => ({ type: 'heading', attrs: { headingId: id, level }, content: [{ type: 'text', text }] });

test('outline derives real ancestry even when heading levels are skipped', async () => {
  const { outline, moveSection } = await import('../src/model.mjs');
  const doc = { type: 'doc', content: [heading('a', '同名', 2), heading('b', '子', 4), heading('c', '孫', 5), heading('d', '同名', 2)] };
  const list = outline(doc);
  assert.deepEqual(list.map(h => [h.id, h.parentId, h.depth]), [['a', null, 0], ['b', 'a', 1], ['c', 'b', 2], ['d', null, 0]]);
  assert.deepEqual(list[2].ancestorIds, ['a', 'b']);
  const moved = outline(moveSection(doc, 0, 1));
  assert.deepEqual(moved.map(h => h.id), ['d', 'a', 'b', 'c']);
  assert.equal(moved.find(h => h.id === 'b').parentId, 'a');
});

test('grouped HTML uses absolute child coordinates and no longer links cards to headings', async () => {
  const { absolutePosition } = await import('../src/flow-model.mjs');
  const { newDocument } = await import('../src/model.mjs');
  const { exportHtml } = await import('../src/export.mjs');
  const doc = newDocument('Test', '## 親\n\n### 子\n\n本文');
  doc.content = { type: 'doc', content: [heading('a', '親', 2), heading('b', '子', 3)] };
  doc.flow = { nodes: [
    { id: 'g', type: 'sceneGroup', position: { x: 40, y: 60 }, style: { width: 320, height: 300 }, data: { label: 'グループ名', headingId: 'a' } },
    { id: 's', type: 'scene', parentId: 'g', position: { x: 20, y: 100 }, data: { label: 'カード名', headingId: 'b', memo: 'PRIVATE_FLOW_MEMO' } }
  ], edges: [] };
  const before = JSON.stringify(doc.flow);
  const position = absolutePosition(doc.flow.nodes[1], doc.flow.nodes);
  const html = exportHtml(doc);
  assert.ok(html.includes(`translate(${position.x},${position.y})`));
  assert.ok(html.includes('>グループ名</tspan>'), 'a group keeps its own name');
  assert.ok(!/<a [^>]*><text/.test(html));
  assert.ok(!html.includes('PRIVATE_FLOW_MEMO'));
  assert.equal(JSON.stringify(doc.flow), before, 'heading ids already in files stay');
});
