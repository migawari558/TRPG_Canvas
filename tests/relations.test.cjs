const test = require('node:test');
const assert = require('node:assert/strict');
const load = () => import('../src/relations/relations-model.mjs');

const npc = (id, extra = {}) => ({ id, kind: 'npc', title: id, body: '', tags: [], ...extra });
const library = (items, relations = {}, extra = {}) => ({ items, relations: { positions: {}, links: [], ...relations }, ...extra });
const apart = cards => cards.every((a, i) => cards.slice(i + 1).every(b => Math.abs(a.position.x - b.position.x) >= 190 || Math.abs(a.position.y - b.position.y) >= 68));

test('NPCs are placed automatically without overlap; other items only when placed', async () => {
  const { mapCards } = await load();
  const data = library([...'abcdefg'].map(id => npc(id)).concat({ id: 'i', kind: 'info', title: 'i', body: '', tags: [] }), { positions: { c: { x: 10, y: 5 } } });
  const before = JSON.stringify(data);
  const cards = mapCards(data);
  assert.deepEqual(cards.map(card => card.item.id), [...'abcdefg']);
  assert.ok(apart(cards));
  assert.deepEqual(mapCards(data), cards);
  assert.equal(JSON.stringify(data), before);
});

test('the first change fixes automatic places and keeps unknown fields', async () => {
  const { mapCards, moveCards } = await load();
  const data = library([npc('a', { voice: 'low' }), npc('b')], { positions: { gone: { x: 1, y: 1 } }, zoom: 2 }, { future: true });
  const shown = mapCards(data);
  const next = moveCards(data, { a: { x: 500.4, y: 300.6 } });
  assert.deepEqual(next.relations.positions.a, { x: 500, y: 301 });
  assert.deepEqual(next.relations.positions.b, shown[1].position);
  assert.deepEqual(next.relations.positions.gone, { x: 1, y: 1 });
  assert.equal(next.relations.zoom, 2);
  assert.equal(next.future, true);
  assert.equal(next.items[0].voice, 'low');
});

test('links: no self links, both directions, label, reverse, delete and restore', async () => {
  const model = await load();
  const data = library([npc('a'), npc('b')]);
  assert.equal(model.addLink(data, 'a', 'a', 'x'), null);
  assert.equal(model.addLink(data, 'a', 'nobody', 'x'), null);
  let next = model.addLink(data, 'a', 'b', 'ab').library;
  assert.equal(model.addLink(next, 'a', 'b', 'again').id, 'ab');
  next = model.addLink(next, 'b', 'a', 'ba').library;
  next = model.setLinkLabel(next, 'ab', ' 幼なじみ ');
  assert.equal(next.relations.links[0].label, '幼なじみ');
  next = model.reverseLink(next, 'ab');
  assert.deepEqual([next.relations.links[0].source, next.relations.links[0].target], ['b', 'a']);
  const removed = model.removeLink(next, 'ab');
  assert.equal(removed.library.relations.links.length, 1);
  assert.equal(model.restore(removed.library, removed.removed).relations.links.length, 2);
});

test('lines of one pair and their labels stay apart at any angle', async () => {
  const { linkGeometry, linkSlots, labelWidth } = await load();
  const links = [{ id: 'ab', source: 'a', target: 'b', label: '恨んでいる' }, { id: 'ba', source: 'b', target: 'a', label: '片思いしている' }];
  const slots = linkSlots(links);
  for (const b of [{ x: 300, y: 0 }, { x: 0, y: 150 }, { x: 300, y: 150 }]) {
    const places = { a: { x: 0, y: 0 }, b };
    const [one, two] = links.map(link => linkGeometry(link, places[link.source], places[link.target], slots.get(link.id)));
    assert.notEqual(one.path, two.path);
    const dx = Math.abs(one.label.x - two.label.x), dy = Math.abs(one.label.y - two.label.y);
    const width = (labelWidth(links[0].label) + labelWidth(links[1].label)) / 2;
    assert.ok(dx >= width || dy >= 20, `${JSON.stringify(b)} ${dx} ${dy}`);
  }
});

test('only non-NPC cards leave the map, with their lines, and can come back', async () => {
  const model = await load();
  const item = { id: 'i', kind: 'data', title: 'i', body: '\n  一行目 \n二行目', tags: [] };
  let data = model.addToMap(library([npc('a'), item]), 'i', { x: 900, y: 0 });
  data = model.addLink(data, 'a', 'i', 'l').library;
  assert.equal(model.removeFromMap(data, 'a'), null);
  const result = model.removeFromMap(data, 'i');
  assert.equal(result.library.items.length, 2);
  assert.equal(result.library.relations.positions.i, undefined);
  assert.equal(result.library.relations.links.length, 0);
  const back = model.restore(result.library, result.removed);
  assert.deepEqual(back.relations.positions.i, { x: 900, y: 0 });
  assert.equal(back.relations.links.length, 1);
  assert.equal(model.bodyLine(item.body), '一行目');
});

test('new cards take a free spot and NPCs are plain library items', async () => {
  const { addNpc, freeSpot, mapCards } = await load();
  const data = library([npc('a')]);
  const spot = freeSpot(data, { x: 0, y: 0 });
  const next = addNpc(data, { id: 'n', title: ' 灯台守 ' }, spot);
  assert.deepEqual(next.items[1], { id: 'n', kind: 'npc', title: '灯台守', body: '', tags: [] });
  assert.ok(apart(mapCards(next)));
});

test('a new card does not land on an existing line', async () => {
  const { freeSpot } = await load();
  const data = library([npc('a'), npc('b')], { positions: { a: { x: 0, y: 0 }, b: { x: 600, y: 0 } }, links: [{ id: 'l', source: 'a', target: 'b', label: '友人' }] });
  const spot = freeSpot(data, { x: 300, y: 0 });
  assert.ok(Math.abs(spot.y) > 40, JSON.stringify(spot));
});
