const test = require('node:test');
const assert = require('node:assert/strict');
const load = name => import(`../src/typing/${name}`);

test('daily count adds net characters and starts over on a new local day', async () => {
  const { addToDay, dailySummary, dayKey } = await load('daily.mjs');
  assert.equal(dayKey(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
  let state = addToDay(null, 120, '2027-01-01');
  state = addToDay(state, -20, '2027-01-01');
  assert.deepEqual(dailySummary(state, '2027-01-01'), { count: 100, streak: 1 });
  assert.equal(dailySummary(state, '2027-01-02').count, 0);
  // Deleting more than was written never shows a negative number.
  assert.deepEqual(dailySummary(addToDay(null, -50, '2027-01-01'), '2027-01-01'), { count: 0, streak: 0 });
});

test('streak counts consecutive writing days, across months, and ends after a gap', async () => {
  const { addToDay, dailySummary } = await load('daily.mjs');
  let state = addToDay(null, 5, '2026-12-31');
  state = addToDay(state, 5, '2027-01-01');
  assert.deepEqual(dailySummary(state, '2027-01-01'), { count: 5, streak: 2 });
  assert.deepEqual(dailySummary(state, '2027-01-02'), { count: 0, streak: 2 }, 'yesterday’s run still stands');
  assert.deepEqual(dailySummary(state, '2027-01-03'), { count: 0, streak: 0 });
  assert.equal(dailySummary(addToDay(state, 1, '2027-01-02'), '2027-01-02').streak, 3);
  assert.equal(dailySummary(addToDay(state, 1, '2027-01-04'), '2027-01-04').streak, 1);
  // A day that netted nothing does not extend the run.
  const idle = addToDay(addToDay(state, 5, '2027-01-02'), -5, '2027-01-02');
  assert.equal(dailySummary(addToDay(idle, 1, '2027-01-03'), '2027-01-03').streak, 1);
});

test('a record from before the history keeps today’s count and the streak', async () => {
  const { addToDay, dailySummary, normalizeDaily } = await load('daily.mjs');
  const old = { day: '2027-01-01', count: 420, base: 6, baseDay: '2026-12-31' };
  const migrated = normalizeDaily(old);
  assert.deepEqual(dailySummary(migrated, '2027-01-01'), { count: 420, streak: 7 });
  // Only the day with a known count appears; earlier streak days are not invented.
  assert.deepEqual(migrated.days, { '2027-01-01': 420 });
  assert.deepEqual(normalizeDaily(migrated), migrated);
  const next = addToDay(old, 10, '2027-01-02');
  assert.deepEqual(next.days, { '2027-01-01': 420, '2027-01-02': 10 });
  assert.deepEqual(dailySummary(next, '2027-01-02'), { count: 10, streak: 8 });
  // A clock set back and forth (travel) resumes each day instead of overwriting it.
  const back = addToDay(next, 5, '2027-01-01');
  assert.equal(back.days['2027-01-01'], 425);
  assert.equal(addToDay(back, 1, '2027-01-02').days['2027-01-02'], 11);
});

test('the history is validated and holds at most 400 days', async () => {
  const { addDays, addToDay, historyLimit, normalizeDaily } = await load('daily.mjs');
  assert.deepEqual(normalizeDaily({ days: { junk: 5, '2027-01-01': 'x', '2027-01-02': 3.9, '2027-01-03': -4 } }).days, { '2027-01-02': 3, '2027-01-03': -4 });
  for (const days of [null, 'x', [1, 2]]) assert.deepEqual(normalizeDaily({ days }).days, {});
  const days = Object.fromEntries(Array.from({ length: 500 }, (_, index) => [addDays('2025-01-01', index), 1]));
  const state = addToDay({ days }, 2, addDays('2025-01-01', 500));
  assert.equal(Object.keys(state.days).length, historyLimit);
  assert.equal(Object.keys(state.days)[0], addDays('2025-01-01', 101));
  assert.equal(state.days[addDays('2025-01-01', 500)], 2);
});

test('calendar weeks start on Sunday, end today and step one date at a time across DST', async () => {
  const { addDays, calendarWeeks, dateOfDay, levelOf, monthLabels } = await load('daily.mjs');
  const zone = process.env.TZ;
  try {
    for (const name of ['America/New_York', 'Australia/Lord_Howe', 'Asia/Tokyo']) {
      process.env.TZ = name;
      const columns = calendarWeeks({ days: { '2026-11-01': 900, '2027-01-01': -5 } }, 53, '2027-01-01');
      const days = columns.flat().filter(Boolean);
      assert.equal(columns.length, 53);
      assert.deepEqual(columns.at(-1).map(day => day?.key || null), ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', null]);
      days.forEach((day, index) => {
        if (index) assert.equal(day.key, addDays(days[index - 1].key, 1), name);
        assert.equal(dateOfDay(day.key).getDay(), index % 7, name);
      });
      assert.equal(days.find(day => day.key === '2026-11-01').count, 900);
      assert.equal(days.at(-1).count, 0, 'a day of net deletions shows as empty');
    }
  } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; }
  assert.deepEqual([-1, 0, 1, 499, 500, 1500, 2999, 3000].map(levelOf), [0, 0, 1, 1, 2, 3, 3, 4]);
  const labels = monthLabels(calendarWeeks(null, 53, '2027-01-01'));
  assert.equal(labels[0].month, 1);
  labels.slice(1).forEach((label, index) => assert.ok(label.index - labels[index].index >= 3));
});

test('the store rereads before writing and keeps characters when a write fails', async () => {
  const stored = new Map(); let full = false;
  globalThis.localStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => { if (full) throw new Error('quota'); stored.set(key, value); } };
  try {
    const { flushDaily, readDaily, readDailyRecord, recordCharacters } = await load('dailyStore.js');
    const { addDays, dayKey } = await load('daily.mjs');
    const today = dayKey(), before = addDays(today, -1);
    recordCharacters(10); flushDaily();
    assert.equal(readDaily().count, 10);
    // Another window writes in between.
    stored.set('trpg-typing-days', JSON.stringify({ day: today, count: 50, base: 1, baseDay: before, days: { [before]: 7, [today]: 50 } }));
    full = true; recordCharacters(5); flushDaily();
    full = false; recordCharacters(1); flushDaily();
    assert.equal(readDaily().count, 56);
    assert.deepEqual(readDailyRecord().days, { [before]: 7, [today]: 56 });
  } finally { delete globalThis.localStorage; }
});

test('stored data and settings that are missing or broken fall back safely', async () => {
  const { normalizeDaily } = await load('daily.mjs');
  assert.deepEqual(normalizeDaily('junk'), { day: '', count: 0, base: 0, baseDay: '', days: {} });
  const { normalizeTyping, typingDefaults } = await load('settings.mjs');
  assert.deepEqual(normalizeTyping(null), typingDefaults);
  assert.deepEqual(normalizeTyping({ caret: 'no', focus: true, volume: 900, other: 1 }), { ...typingDefaults, focus: true, volume: 100 });
});

test('only the author’s own edits count, by the size of the change', async () => {
  const { characterDelta, createdBlocks, isAuthorEdit } = await load('transaction.mjs');
  const { Schema } = await import('@tiptap/pm/model');
  const { EditorState } = await import('@tiptap/pm/state');
  const { wrapIn, splitBlock } = await import('@tiptap/pm/commands');
  const schema = new Schema({ nodes: {
    doc: { content: 'block+' }, paragraph: { group: 'block', content: 'text*' },
    blockquote: { group: 'block', content: 'block+' }, gmNote: { group: 'block', content: 'block+' }, text: {}
  } });
  const p = text => schema.node('paragraph', null, text ? schema.text(text) : []);
  const state = EditorState.create({ doc: schema.node('doc', null, [p('灯台 へ'), p('')]) });
  assert.equal(characterDelta(state.tr.insertText('向かう　朝', 5)), 4);
  assert.equal(characterDelta(state.tr.delete(1, 3)), -2);
  assert.equal(characterDelta(state.tr.replaceWith(0, state.doc.content.size, p('ab'))), -1);
  assert.equal(isAuthorEdit(state.tr.insertText('x', 1).setMeta('preventUpdate', true)), false);
  assert.equal(isAuthorEdit(state.tr.insertText('x', 1).setMeta('addToHistory', false)), false);

  let wrapped;
  wrapIn(schema.nodes.blockquote)(state.apply(state.tr), tr => { wrapped = tr; });
  assert.equal(characterDelta(wrapped), 0);
  assert.deepEqual(createdBlocks(wrapped), [0]);
  assert.deepEqual(createdBlocks(wrapped.setMeta('history$', {})), [], 'undo and redo stay still');

  const inside = EditorState.create({ doc: schema.node('doc', null, [schema.node('gmNote', null, [p('ab')])]) });
  assert.deepEqual(createdBlocks(inside.tr.insertText('c', 3)), [], 'typing inside a block');
  let split;
  splitBlock(inside.apply(inside.tr.setSelection(require('@tiptap/pm/state').TextSelection.create(inside.doc, 3))), tr => { split = tr; });
  assert.deepEqual(createdBlocks(split), [], 'a new line inside a block');
  const block = schema.node('gmNote', null, [p('z')]);
  assert.equal(createdBlocks(inside.tr.insert(inside.doc.content.size, block)).length, 1);
  assert.deepEqual(createdBlocks(inside.tr.insert(inside.doc.content.size, block).setMeta('uiEvent', 'paste')), []);
  assert.deepEqual(createdBlocks(inside.tr.replaceWith(0, inside.doc.content.size, [block, block])), [], 'whole manuscript replaced');
});
