const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const text = (value, marks) => ({ type: 'text', text: value, ...(marks ? { marks: marks.map(type => ({ type })) } : {}) });
const paragraph = (...content) => content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
const doc = (...content) => ({ type: 'doc', content });
const pin = (memo, marks) => ({ type: 'todoPin', attrs: { memo }, ...(marks ? { marks: marks.map(type => ({ type })) } : {}) });
const ref = name => ({ type: 'libraryRef', attrs: { name } });
const hasChip = json => /"(todoPin|libraryRef)"/.test(JSON.stringify(json));

test('chips are saved as plain text and read back, keeping marks and escapes', async () => {
  const { encodeContent, decodeContent } = await import('../src/inline-tokens.mjs');
  const live = doc(
    { type: 'heading', attrs: { level: 2 }, content: [text('灯台'), pin('')] },
    paragraph(text('前', ['bold']), pin('a]b\\c [x] [[y]]', ['bold']), text('後', ['bold']), ref('遥]\\')),
    { type: 'blockquote', content: [paragraph(ref('手紙'))] }
  );
  const saved = encodeContent(live);
  assert.equal(hasChip(saved), false);
  assert.deepEqual(saved.content[0].content, [text('灯台[TODO]')]);
  assert.deepEqual(saved.content[1].content, [text('前[TODO: a\\]b\\\\c [x\\] [[y\\]\\]]後', ['bold']), text('[[遥\\]\\\\]]')]);
  assert.deepEqual(decodeContent(saved), live);
  assert.deepEqual(encodeContent(decodeContent(saved)), saved);
  assert.equal(encodeContent(saved), saved);
  assert.deepEqual(encodeContent(doc(paragraph(pin('改\n行')))), doc(paragraph(text('[TODO: 改 行]'))));
});

test('code, unusual spellings and documents without tokens are left exactly as they are', async () => {
  const { encodeContent, decodeContent } = await import('../src/inline-tokens.mjs');
  const untouched = doc(
    paragraph(text('[TODO: x] [[y]]', ['code'])),
    { type: 'codeBlock', content: [text('[TODO] [[name]]')] },
    paragraph(text('[TODO: ] [TODO:詰め] [[]] [TODO: a\\b] [[閉じていない [x] a\\')),
    paragraph()
  );
  assert.equal(decodeContent(untouched), untouched);
  assert.equal(encodeContent(untouched), untouched);
  // Any saved text survives a load and save unchanged.
  for (const value of ['[[TODO]]', '[[TODO]', '[TODO: [TODO]]', 'a\\[TODO]b', '[TODO][TODO][[a]][[a]]', '[TODO: x\\]]]]']) {
    const saved = doc(paragraph(text(value)));
    assert.deepEqual(encodeContent(decodeContent(saved)), saved, value);
  }
});

test('exports drop TODO notes and show references as names; counts ignore notes', async () => {
  const { stripForExport, countTodos } = await import('../src/inline-tokens.mjs');
  const { exportHtml } = await import('../src/export.mjs');
  const { characterCount, outline } = await import('../src/model.mjs');
  const saved = doc(
    { type: 'heading', attrs: { level: 2 }, content: [text('灯台[TODO: 見出しメモ]')] },
    paragraph(text('[TODO: 段落ごと秘密]')),
    paragraph(text('主人は[[遥]]です[TODO]', ['bold'])),
    { type: 'blockquote', content: [paragraph(text('[TODO]'))] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph(text('[TODO: 項目]'))] }] },
    paragraph(),
    { type: 'codeBlock', content: [text('[TODO: code]')] }
  );
  assert.equal(countTodos(saved), 5);
  const stripped = stripForExport(saved);
  assert.deepEqual(stripped.content.map(node => node.type), ['heading', 'paragraph', 'blockquote', 'bulletList', 'paragraph', 'codeBlock']);
  assert.deepEqual(stripped.content[1].content, [text('主人は遥です', ['bold'])]);
  assert.deepEqual(stripped.content[2].content, [paragraph()]);
  const html = exportHtml({ title: 'T', markdown: '', content: saved, flow: { nodes: [], edges: [] }, library: { items: [{ id: 'a', title: '遥', body: '正体は秘密' }] } });
  assert.ok(html.includes('主人は遥です'));
  for (const secret of ['見出しメモ', '段落ごと秘密', '[[', '正体は秘密', 'TODO: 項目']) assert.ok(!html.includes(secret), secret);
  assert.ok(html.includes('[TODO: code]'));
  const fromMarkdown = exportHtml({ title: 'T', markdown: '本文[TODO: 秘密]と[[遥]]', flow: { nodes: [], edges: [] } });
  assert.ok(fromMarkdown.includes('本文と遥') && !fromMarkdown.includes('秘密'));
  assert.equal(characterCount({ content: doc(paragraph(text('あい[TODO: うえお]'), pin('かき'), ref('くけ'))) }), 4);
  assert.equal(characterCount({ markdown: 'あい [TODO: うえお] [[くけ]]' }), 4);
  assert.equal(outline(saved)[0].text, '灯台');
});

test('Markdown keeps the syntax and reads it back', async () => {
  const { markdown } = await import('../src/export.mjs');
  const { todoToken, referenceToken } = await import('../src/inline-tokens.mjs');
  const html = markdown.render(`**${todoToken('a]b *c*')}** ${referenceToken('遥')}\n\n[TODO]: あとで\n\n\`[TODO]\` [TODO](https://example.com)`);
  assert.ok(html.includes('<strong><span data-todo-pin="" data-memo="a]b *c*">'), html);
  assert.ok(html.includes('<span data-library-ref="" data-name="遥">[[遥]]</span>'));
  assert.ok(html.includes('data-memo=""') && html.includes('あとで'), 'A note followed by a colon is not swallowed');
  assert.ok(html.includes('<code>[TODO]</code>') && html.includes('<a href="https://example.com">TODO</a>'));
});

test('the library is tolerated when broken and keeps relations', async () => {
  const { normalizeLibrary, upsertItem, removeItem, filterItems, parseTags, allTags } = await import('../src/library-model.mjs');
  for (const raw of [undefined, null, 5, {}, { items: 'x', relations: [] }]) assert.deepEqual(normalizeLibrary(raw), { items: [], relations: { positions: {}, links: [] } });
  const raw = { future: 1, items: [null, { id: 'a', kind: 'npc', title: ' 遥 ', tags: ['港', 2, '港'], extra: true }, { id: 'b', kind: '??', body: 3 }], relations: { positions: { a: { x: 1, y: 2 }, b: { x: 3, y: 4 } }, links: [{ id: 'l', source: 'a', target: 'b', label: '友' }, { id: 'm', source: 'b', target: 'b' }] } };
  const library = normalizeLibrary(raw);
  assert.equal(library.future, 1);
  assert.deepEqual(library.items.map(item => [item.id, item.kind, item.title, item.body, item.tags, item.extra]), [['a', 'npc', '遥', '', ['港'], true], ['b', '??', '', '', [], undefined]]);
  assert.deepEqual(library.relations, raw.relations);
  const edited = upsertItem(library, { id: 'a', title: '水城遥' });
  assert.deepEqual([edited.items[0].title, edited.items[0].extra, edited.relations], ['水城遥', true, raw.relations]);
  const removed = removeItem(edited, 'a');
  assert.deepEqual(removed.items.map(item => item.id), ['b']);
  assert.deepEqual(removed.relations, { positions: { b: { x: 3, y: 4 } }, links: [raw.relations.links[1]] });
  assert.deepEqual(parseTags('港、灯台, 港，'), ['港', '灯台']);
  assert.deepEqual(allTags(library), ['港']);
  assert.equal(filterItems(library.items, { tags: ['港'], query: '遥', kind: 'npc' }).length, 1);
  assert.equal(filterItems(library.items, { kind: 'data' }).length, 0);
});

test('a saved scenario keeps library data and counts without TODO notes', async () => {
  const storage = require('../electron/storage.cjs');
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'trpg-library-'));
  try {
    const library = { items: [{ id: 'a', kind: 'npc', title: '遥', body: '', tags: [] }], relations: { positions: {}, links: [] } };
    await storage.save(folder, { id: 'one', version: 1, title: 'T', markdown: '', flow: { nodes: [], edges: [] }, library, content: doc(paragraph(text('あい[TODO: うえお][[くけ]]'))) }, null);
    assert.deepEqual((await storage.read(folder, 'one')).doc.library, library);
    assert.equal((await storage.list(folder)).documents[0].characterCount, 4);
  } finally { await fs.rm(folder, { recursive: true, force: true }); }
});

test('Word export drops TODO notes and keeps reference names', async () => {
  const { exportDocx } = await import('../src/docx-export.mjs');
  const bytes = await exportDocx({ title: 'T', flow: { nodes: [], edges: [] }, content: doc(paragraph(text('主人は[[遥]][TODO: 秘密]です'))) }, { includeFlow: false });
  const xml = await (await require('jszip').loadAsync(bytes)).file('word/document.xml').async('string');
  assert.ok(xml.includes('主人は遥です') && !xml.includes('秘密') && !xml.includes('[['));
});

const exported = async content => {
  const { encodeContent } = await import('../src/inline-tokens.mjs');
  const { exportHtml } = await import('../src/export.mjs');
  return exportHtml({ title: 't', markdown: '', flow: { nodes: [], edges: [] }, content: encodeContent(content) }).split('class="scenario-body">')[1];
};

test('a pin inside code is never saved as code, so its memo cannot leak', async () => {
  const { encodeContent, stripForExport } = await import('../src/inline-tokens.mjs');
  const inBlock = doc({ type: 'codeBlock', content: [text('x '), pin('SECRET'), ref('鍵')] });
  assert.deepEqual(encodeContent(inBlock), doc({ type: 'codeBlock', content: [text('x 鍵')] }, paragraph(text('[TODO: SECRET]'))));
  const marked = doc(paragraph(pin('SECRET', ['code']), { ...ref('鍵'), marks: [{ type: 'code' }] }));
  assert.deepEqual(encodeContent(marked), doc(paragraph(text('[TODO: SECRET]'), text('鍵', ['code']))));
  for (const content of [inBlock, marked]) {
    assert.ok(!(await exported(content)).includes('SECRET'));
    assert.ok(!JSON.stringify(stripForExport(content)).includes('SECRET'), 'Live pins in code are dropped too');
  }
});

test('a bracket before a token is never swallowed by a reference', async () => {
  const { encodeContent, decodeContent } = await import('../src/inline-tokens.mjs');
  for (const live of [doc(paragraph(text('[['), pin('SECRET'), text(']]'))), doc(paragraph(text('['), pin(''), text(']'))), doc(paragraph(text('['), ref('a[1]'), text(']')))]) {
    assert.deepEqual(decodeContent(encodeContent(live)), live);
    assert.ok(!(await exported(live)).includes('SECRET'));
  }
});

test('a token before a bracketed remark does not turn into a link', async () => {
  const { markdown } = await import('../src/export.mjs');
  for (const source of ['[[Bob]](enemy)', '[TODO: x](y)', '[TODO]\\(y)']) {
    const html = markdown.render(source);
    assert.ok(!html.includes('<a ') && html.includes('data-'), `${source} -> ${html}`);
  }
  const TurndownService = require('turndown');
  const { addInlineTokenRules } = await import('../src/inline-tokens.mjs');
  const converter = new TurndownService();
  addInlineTokenRules(converter);
  const out = converter.turndown('<p><span data-todo-pin="" data-memo="">[TODO]</span>(y) <span data-library-ref="" data-name="Bob">[[Bob]]</span>(enemy)</p>');
  assert.equal(out, '[TODO]\\(y) [[Bob]]\\(enemy)');
  assert.ok(!markdown.render(out).includes('<a '));
});

test('unknown kinds and fields survive an edit', async () => {
  const { normalizeLibrary, upsertItem, filterItems, kindLabel } = await import('../src/library-model.mjs');
  const library = normalizeLibrary({ items: [{ id: 'a', kind: 'place', title: 'x', color: 'red' }] });
  assert.deepEqual([library.items[0].kind, library.items[0].color], ['place', 'red']);
  assert.equal(upsertItem(library, { id: 'a', body: 'b' }).items[0].kind, 'place');
  assert.equal(kindLabel('place'), '情報');
  assert.equal(filterItems(library.items, { kind: 'info' }).length, 1);
});

test('memos never reach the label of an exported checklist', async () => {
  const { markdown } = await import('../src/export.mjs');
  assert.ok(!markdown.render('- [ ] buy [TODO: SECRET] [[鍵]]', { plain: true }).includes('SECRET'));
});

test('search finds reference names, and replacing them is safe and undoable', async () => {
  const { Schema } = await import('@tiptap/pm/model');
  const { EditorState } = await import('@tiptap/pm/state');
  const { history, undo } = await import('@tiptap/pm/history');
  const { SearchReplace, findMatches, replaceMatches, searchKey } = await import('../src/SearchReplace.js');
  const schema = new Schema({ nodes: { doc: { content: 'paragraph+' }, paragraph: { content: 'inline*' }, text: { group: 'inline' }, libraryRef: { group: 'inline', inline: true, atom: true, attrs: { name: {} } } } });
  const start = schema.nodeFromJSON(doc(paragraph(text('主は'), ref('灯台の鍵'), text('と鍵'))));
  function editorFor(kinds) {
    const editor = { isEditable: true, storage: { libraryRef: { kinds } } };
    editor.state = EditorState.create({ doc: start, plugins: [history(), ...SearchReplace.config.addProseMirrorPlugins()] });
    editor.view = { dispatch: tr => { editor.state = editor.state.apply(tr); } };
    return editor;
  }
  const search = (editor, query) => editor.view.dispatch(editor.state.tr.setMeta(searchKey, { query, active: 0 }));
  const inline = editor => JSON.parse(JSON.stringify(editor.state.doc.toJSON().content[0].content));
  assert.equal(findMatches(start, '鍵').length, 2);
  const known = editorFor(new Map([['灯台の扉', 'info']]));
  search(known, '鍵');
  replaceMatches(known, '扉', true);
  assert.deepEqual(inline(known), [text('主は'), ref('灯台の扉'), text('と扉')]);
  undo(known.state, known.view.dispatch);
  assert.ok(known.state.doc.eq(start));
  const unknown = editorFor(new Map());
  search(unknown, 'は灯');
  replaceMatches(unknown, 'が古い灯', true);
  assert.deepEqual(inline(unknown), [text('主が古い灯台の鍵と鍵')]);
  const chip = editorFor(new Map());
  search(chip, '台の');
  replaceMatches(chip, '台と', true);
  assert.deepEqual(inline(chip), [text('主は'), ref('灯台と鍵'), text('と鍵')]);
  const twice = editorFor(new Map());
  search(twice, '台');
  replaceMatches(twice, '台台', true);
  assert.deepEqual(inline(twice), [text('主は'), ref('灯台台の鍵'), text('と鍵')]);
  assert.equal(searchKey.getState(twice.state).matches.length, 2);
});

test('code applied in the editor hands pins on instead of keeping them, and one undo restores', async () => {
  const { Schema } = await import('@tiptap/pm/model');
  const { EditorState, Plugin, TextSelection } = await import('@tiptap/pm/state');
  const { toggleMark, setBlockType } = await import('@tiptap/pm/commands');
  const { history, undo } = await import('@tiptap/pm/history');
  const { liftPinsFromCode } = await import('../src/library/nodes.js');
  const atom = attrs => ({ group: 'inline', inline: true, atom: true, attrs });
  const schema = new Schema({
    nodes: { doc: { content: 'block+' }, paragraph: { group: 'block', content: 'inline*' }, codeBlock: { group: 'block', content: '(text | todoPin | libraryRef)*', code: true, marks: '' }, text: { group: 'inline' }, todoPin: atom({ memo: {} }), libraryRef: atom({ name: {} }) },
    marks: { code: {} }
  });
  const start = schema.nodeFromJSON(doc(paragraph(text('a '), pin('SECRET'), ref('鍵'))));
  for (const command of [toggleMark(schema.marks.code), setBlockType(schema.nodes.codeBlock)]) {
    let state = EditorState.create({ doc: start, plugins: [history(), new Plugin({ appendTransaction: (_trs, _old, next) => liftPinsFromCode(next) })] });
    const dispatch = tr => { state = state.apply(tr); };
    dispatch(state.tr.setSelection(TextSelection.create(state.doc, 1, state.doc.content.size - 1)));
    command(state, dispatch);
    const pins = [];
    state.doc.descendants((node, _pos, parent) => { if (node.type.name === 'todoPin') pins.push([node.attrs.memo, parent.type.name, node.marks.length]); else assert.notEqual(node.type.name, 'libraryRef'); });
    assert.deepEqual(pins, [['SECRET', 'paragraph', 0]]);
    undo(state, dispatch);
    assert.ok(state.doc.eq(start));
  }
});
