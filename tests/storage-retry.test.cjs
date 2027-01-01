const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { writeAtomic } = require('../electron/storage.cjs');

const failure = code => Object.assign(new Error(code), { code });
async function folder(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'trpg-rename-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

test('a briefly locked destination is retried until the rename succeeds', async t => {
  const dir = await folder(t), dest = path.join(dir, 'a.json');
  const codes = ['EPERM', 'EACCES', 'EBUSY'];
  let calls = 0;
  await writeAtomic(dest, '{}', async (from, to) => {
    if (calls < codes.length) throw failure(codes[calls++]);
    calls++;
    await fs.rename(from, to);
  });
  assert.equal(calls, 4);
  assert.deepEqual(await fs.readdir(dir), ['a.json']);
});

test('a rename that stays locked throws after about a second and removes the temp file', async t => {
  const dir = await folder(t);
  let calls = 0;
  const started = Date.now();
  await assert.rejects(writeAtomic(path.join(dir, 'a.json'), '{}', async () => { calls++; throw failure('EPERM'); }), { code: 'EPERM' });
  assert.equal(calls, 6);
  assert.ok(Date.now() - started >= 900);
  assert.deepEqual(await fs.readdir(dir), []);
});

test('other errors are not retried', async t => {
  const dir = await folder(t);
  let calls = 0;
  await assert.rejects(writeAtomic(path.join(dir, 'a.json'), '{}', async () => { calls++; throw failure('ENOSPC'); }), { code: 'ENOSPC' });
  assert.equal(calls, 1);
  assert.deepEqual(await fs.readdir(dir), []);
});
