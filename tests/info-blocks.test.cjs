const test = require('node:test');
const assert = require('node:assert/strict');

const paragraph = text => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : undefined });
const quote = (...lines) => ({ type: 'blockquote', content: lines.map(paragraph) });
const documentOf = (...content) => ({ title: 'T', markdown: '', flow: { nodes: [], edges: [] }, content: { type: 'doc', content } });

async function stateOf(content, caret) {
  const { getSchema } = await import('@tiptap/core');
  const { default: StarterKit } = await import('@tiptap/starter-kit');
  const { EditorState, TextSelection } = await import('@tiptap/pm/state');
  const { SharedInformation } = await import('../src/InfoBlocks.js');
  const { GmNote } = await import('../src/GmNote.js');
  const { TaskList } = await import('@tiptap/extension-task-list');
  const { TaskItem } = await import('@tiptap/extension-task-item');
  const { Image } = await import('@tiptap/extension-image');
  const schema = getSchema([StarterKit.configure({ blockquote: false }), SharedInformation, GmNote, TaskList, TaskItem, Image]);
  const doc = schema.nodeFromJSON({ type: 'doc', content });
  let position = 0;
  doc.descendants((node, pos) => { if (node.isText && node.text.includes(caret.text)) position = pos + node.text.indexOf(caret.text) + caret.offset; if (caret.empty && node.type.name === 'paragraph' && !node.content.size) position = pos + 1; });
  return EditorState.create({ doc, selection: TextSelection.create(doc, position) });
}
const run = (command, state) => { let next = state; assert.ok(command(state, tr => { next = state.apply(tr); })); next.doc.check(); return next; };
const shape = state => state.doc.toJSON().content.map(node => [node.type, (node.content || []).map(child => child.content?.[0]?.text || '')]);

test('a second block follows the first without a blank line, and the caret moves into it', async () => {
  const { splitInfoBlock } = await import('../src/InfoBlocks.js');
  for (const type of ['blockquote', 'gmNote']) {
    const next = run(splitInfoBlock, await stateOf([{ type, content: [paragraph('一つ目')] }, paragraph('本文')], { text: '一つ目', offset: 3 }));
    assert.deepEqual(shape(next), [[type, ['一つ目']], [type, ['']], ['paragraph', ['']]].map((item, index) => index === 2 ? ['paragraph', ['']] : item));
    assert.equal(next.selection.$from.node(1), next.doc.child(1));
  }
});

test('splitting at the caret keeps every character and opens no empty paragraph', async () => {
  const { splitInfoBlock } = await import('../src/InfoBlocks.js');
  const middle = run(splitInfoBlock, await stateOf([quote('前半後半')], { text: '前半後半', offset: 2 }));
  assert.deepEqual(shape(middle), [['blockquote', ['前半']], ['blockquote', ['後半']]]);
  for (const caret of [{ text: 'A', offset: 1 }, { text: 'B', offset: 0 }]) {
    const next = run(splitInfoBlock, await stateOf([quote('A', 'B')], caret));
    assert.deepEqual(shape(next), [['blockquote', ['A']], ['blockquote', ['B']]]);
    assert.equal(next.selection.$from.parent.textContent, 'B');
  }
  const afterEnter = run(splitInfoBlock, await stateOf([quote('A', '')], { empty: true }));
  assert.deepEqual(shape(afterEnter), [['blockquote', ['A']], ['blockquote', ['']]]);
});

test('leaving a block reuses the empty line below it', async () => {
  const { leaveInfoBlock } = await import('../src/InfoBlocks.js');
  const reused = run(leaveInfoBlock, await stateOf([quote('A'), paragraph('')], { text: 'A', offset: 1 }));
  assert.equal(reused.doc.childCount, 2);
  const added = run(leaveInfoBlock, await stateOf([quote('A'), quote('B')], { text: 'A', offset: 1 }));
  assert.deepEqual(added.doc.toJSON().content.map(node => node.type), ['blockquote', 'paragraph', 'blockquote']);
});

test('neighbouring blocks stay separate in Markdown and exported HTML', async () => {
  const { markdown, exportHtml } = await import('../src/export.mjs');
  assert.equal(markdown.render('> A\n\n> B').match(/<blockquote>/g).length, 2);
  assert.equal(markdown.render(':::gm\nA\n:::\n\n:::gm\nB\n:::').match(/<aside /g).length, 2);
  const html = exportHtml(documentOf(quote('A'), quote('B')));
  assert.equal(html.match(/<div class="copy-block">/g).length, 2);
  assert.ok(!html.includes('<p class="blank-line">'));
});

test('a copy button does not push the first line of shared information down', async () => {
  const { exportHtml } = await import('../src/export.mjs');
  const html = exportHtml(documentOf(quote('表題')));
  assert.doesNotMatch(html, /\.copy-block[^{}]*\{[^}]*padding-top/);
});

test('custom themes store optional block backgrounds and keep their text readable', async () => {
  const { loadCustomThemes, saveCustomTheme, getTheme, previewCustomTheme } = await import('../src/themes.mjs');
  const { exportHtml } = await import('../src/export.mjs');
  const luminance = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);
  const stored = new Map(), storage = { getItem: key => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) };
  loadCustomThemes(storage);
  const base = { name: '枠の色', baseId: 'forest', background: '#ffffff', accent: '#30599a', heading: '#30599a' };
  const automatic = previewCustomTheme(base);
  assert.equal(automatic.quote, undefined);
  assert.match(automatic.colors.quote, /^#[\da-f]{6}$/);
  const saved = saveCustomTheme({ ...base, quote: '#162C2B', note: '#808080', code: 'red;}' }, storage);
  assert.equal(saved.colors.quote, '#162c2b');
  assert.equal(saved.code, undefined);
  for (const key of ['quote', 'note', 'code']) assert.ok(contrast(saved.colors[`${key}Text`], saved.colors[key]) >= 4.5, key);
  assert.ok(contrast(saved.colors.noteMuted, saved.colors.note) >= 4.45);
  loadCustomThemes(storage);
  assert.equal(getTheme(saved.id).colors.note, '#808080');
  const html = exportHtml(documentOf(quote('A')), { theme: saved.id });
  assert.ok(html.includes(`background:#162c2b;color:${saved.colors.quoteText}`));
  loadCustomThemes({ getItem: () => null });
});
