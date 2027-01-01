const test = require('node:test');
const assert = require('node:assert/strict');

const paragraph = text => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : undefined });
const line = (speaker, ...texts) => ({ type: 'dialogue', attrs: { speaker }, content: texts.map(paragraph) });

async function stateOf(content, find) {
  const { getSchema, Node } = await import('@tiptap/core');
  const { default: StarterKit } = await import('@tiptap/starter-kit');
  const { EditorState, TextSelection } = await import('@tiptap/pm/state');
  const schema = getSchema([StarterKit, Node.create({ name: 'dialogue', group: 'block', content: 'paragraph+', defining: true, addAttributes: () => ({ speaker: { default: '' } }) })]);
  const doc = schema.nodeFromJSON({ type: 'doc', content });
  let position = 0;
  doc.descendants((node, pos) => { if (node.type.name === 'paragraph' && node.textContent === find) position = pos + 1 + node.content.size; });
  return EditorState.create({ doc, selection: TextSelection.create(doc, position) });
}
const shape = doc => doc.toJSON().content.map(node => [node.type, node.attrs?.speaker, (node.content || []).map(child => child.text || child.content?.[0]?.text || '')]);

test('the next speaker follows directly, also from a line just opened or between two lines', async () => {
  const { appendDialogue } = await import('../src/dialogue-commands.js');
  const run = state => { let next = state; assert.ok(appendDialogue(state, tr => { next = state.apply(tr); })); next.doc.check(); return next; };
  const end = run(await stateOf([line('A', 'やあ'), paragraph('本文')], 'やあ'));
  assert.deepEqual(shape(end.doc), [['dialogue', 'A', ['やあ']], ['dialogue', '', ['']], ['paragraph', undefined, ['本文']]]);
  assert.equal(end.selection.$from.node(1), end.doc.child(1));
  assert.deepEqual(shape(run(await stateOf([line('A', 'やあ', '')], '')).doc), [['dialogue', 'A', ['やあ']], ['dialogue', '', ['']]]);
  assert.deepEqual(shape(run(await stateOf([line('A', 'やあ'), line('B', 'どうも')], 'やあ')).doc).map(item => item[1]), ['A', '', 'B']);
  const unused = await stateOf([line('A', '')], '');
  assert.equal(run(unused).doc, unused.doc, 'an unused line is not repeated');
  assert.equal(appendDialogue(await stateOf([paragraph('本文')], '本文'), () => {}), false);
});

test('a name on a later line hands that line to the next speaker, and the first line is left alone', async () => {
  const { changeSpeaker } = await import('../src/dialogue-commands.js');
  const apply = (state, speaker) => { const tr = state.tr, { $from } = state.selection; const done = changeSpeaker({ doc: state.doc, tr }, { from: $from.start(), to: $from.pos }, speaker); tr.doc.check(); return [done, shape(tr.doc), tr]; };
  const [done, doc, tr] = apply(await stateOf([line('A', 'やあ', '::B', '続き')], '::B'), 'B');
  assert.ok(done); assert.deepEqual(doc, [['dialogue', 'A', ['やあ']], ['dialogue', 'B', ['', '続き']]]);
  assert.equal(tr.selection.$from.node(1).attrs.speaker, 'B');
  assert.equal(apply(await stateOf([line('A', '::B')], '::B'), 'B')[0], false);
  assert.equal(apply(await stateOf([paragraph('::B')], '::B'), 'B')[0], false);
});

test('the speaker before last is offered first and the last one at the end', async () => {
  const { speakerSuggestions } = await import('../src/library/manuscript.js');
  const state = await stateOf([line('A', '一'), line('B', '二'), line('', '三'), line('C', '四')], '三');
  const library = { items: [{ id: '1', kind: 'npc', title: 'N', body: '', tags: [] }, { id: '2', kind: 'info', title: '手紙', body: '', tags: [] }], relations: { positions: {}, links: [] } };
  assert.deepEqual(speakerSuggestions(state.doc, state.selection.$from.before(1), library), ['A', 'N', 'C', 'B']);
});

test('lines of a conversation survive Markdown and sit close together in HTML', async () => {
  const { markdown, exportHtml } = await import('../src/export.mjs'), { dialogueToMarkdown } = await import('../src/dialogue-markdown.mjs');
  const html = markdown.render(dialogueToMarkdown('A', 'やあ') + dialogueToMarkdown('B', 'どうも'));
  assert.deepEqual([...html.matchAll(/data-speaker="(.)"/g)].map(match => match[1]), ['A', 'B']);
  assert.match(exportHtml({ title: 'T', markdown: '', flow: { nodes: [], edges: [] }, content: { type: 'doc', content: [line('A', 'やあ'), line('B', 'どうも')] } }, { includeFlow: false }), /\.dialogue \+ \.dialogue\{margin-top:\.15em\}/);
});

test('renaming a character renames the speakers with that name, and nobody else', async () => {
  const { renameReferences } = await import('../src/library/manuscript.js');
  const run = async speakers => {
    const editor = { state: await stateOf([line('遥', '一'), line('遥か', '二'), paragraph('遥')], '一') };
    editor.view = { dispatch: tr => { editor.state = editor.state.apply(tr); } };
    renameReferences(editor, '遥', 'はるか', speakers);
    return shape(editor.state.doc);
  };
  assert.deepEqual(await run(true), [['dialogue', 'はるか', ['一']], ['dialogue', '遥か', ['二']], ['paragraph', undefined, ['遥']]]);
  assert.equal((await run(false))[0][1], '遥');
});
