const test = require('node:test'), assert = require('node:assert/strict');
const flow = label => ({ nodes: [{ id: 'a', type: 'scene', position: { x: 0, y: 0 }, data: { label } }], edges: [] });
const state = (patch = {}) => ({ type: 'state', docId: 'doc-1', session: 'x:1', title: 'T', appearance: {}, saveState: 'saved', ack: 0, ...patch });

test('only an edit made on the load that is open now is applied', async () => {
  const { acceptsChange } = await import('../src/plot/plot-sync.mjs');
  const sent = { docId: 'doc-1', session: 'x:2' };
  const edit = { docId: 'doc-1', session: 'x:2' };
  assert.ok(acceptsChange(sent, 'doc-1', edit));
  assert.ok(!acceptsChange(sent, 'doc-2', edit), 'the main window already switched scenario');
  assert.ok(!acceptsChange(sent, 'doc-1', { ...edit, session: 'x:1' }), 'edit of an earlier load of the same file');
  assert.ok(!acceptsChange(sent, 'doc-1', { ...edit, docId: 'doc-2' }));
  assert.ok(!acceptsChange({ docId: null, session: null }, undefined, { docId: null, session: null }));
});

test('the plot keeps an unacknowledged edit instead of taking an older state', async () => {
  const { idleClient, clientReceive, clientChange } = await import('../src/plot/plot-sync.mjs');
  let client = clientReceive(idleClient, state({ flow: flow('start') })).state;
  const edit = clientChange(client, flow('dragged'));
  assert.deepEqual([edit.send.docId, edit.send.session, edit.send.seq], ['doc-1', 'x:1', 1]);
  client = clientReceive(edit.state, state({ flow: flow('start') })).state;
  assert.equal(client.flow.nodes[0].data.label, 'dragged');
  client = clientReceive(client, state({ ack: 1 })).state;
  assert.equal(client.flow.nodes[0].data.label, 'dragged', 'an acknowledgement carries no cards back');
  client = clientReceive(client, state({ ack: 1, flow: flow('from main') })).state;
  assert.equal(client.flow.nodes[0].data.label, 'from main');
});

test('a conflict copy gets the pending edit again; another scenario never does', async () => {
  const { idleClient, clientReceive, clientChange } = await import('../src/plot/plot-sync.mjs');
  const client = clientChange(clientReceive(idleClient, state({ flow: flow('start') })).state, flow('edited')).state;
  const renamed = clientReceive(client, state({ docId: 'copy-1' }));
  assert.deepEqual([renamed.send.type, renamed.send.docId, renamed.send.seq], ['change', 'copy-1', 2]);
  assert.equal(renamed.send.flow.nodes[0].data.label, 'edited');
  const switched = clientReceive(client, state({ docId: 'doc-2', session: 'x:2', flow: flow('other') }));
  assert.equal(switched.send, null);
  assert.equal(switched.state.flow.nodes[0].data.label, 'other');
  const idle = clientReceive(client, state({ docId: null }));
  assert.equal(idle.state.session, null);
  assert.equal(clientChange(idle.state, flow('late')).send, null, 'an idle plot cannot send edits');
  assert.equal(clientReceive(idleClient, state()).send.type, 'ready', 'a state without cards asks for all of it');
});
