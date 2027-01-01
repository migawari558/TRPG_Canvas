// Android must open, show, edit and save chips and library data without loss.
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
const output = path.resolve('.test-output/library-mobile');
const dist = path.resolve(process.env.TEST_DIST || path.join(__dirname, '../.test-output/mobile-dist'));
app.setPath('userData', path.join(output, `profile-${Date.now()}`));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ width: 412, height: 820, show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    const errors = [];
    win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
    const js = async code => { const result = await win.webContents.executeJavaScript(code, true).catch(() => { throw new Error(`failed: ${code}\n${errors.join()}`); }); await delay(150); return result; };
    const text = value => ({ type: 'text', text: value });
    const library = { items: [{ id: 'a', kind: 'info', title: '鍵', body: '', tags: [] }], relations: { positions: { a: { x: 1, y: 2 } }, links: [] } };
    const content = { type: 'doc', content: [
      { type: 'paragraph', content: [text('扉は[[鍵]]で開く[TODO: 扉の場所]')] },
      { type: 'codeBlock', content: [text('[TODO]')] }
    ] };
    const entry = { key: 'seed', doc: { id: 'seed', version: 1, title: '端末', markdown: '', updatedAt: new Date().toISOString(), flow: { nodes: [], edges: [] }, library, content } };
    const drafts = (mode, action) => js(`new Promise((resolve,reject)=>{const open=indexedDB.open('trpg-canvas-mobile',1);open.onupgradeneeded=()=>open.result.createObjectStore('drafts',{keyPath:'key'});open.onsuccess=()=>{const tx=open.result.transaction('drafts',${JSON.stringify(mode)}),request=tx.objectStore('drafts').${action};tx.oncomplete=()=>{open.result.close();resolve(request.result)};tx.onerror=()=>reject(tx.error)}})`);
    await win.loadFile(path.join(dist, 'index.html')); await delay(800);
    await drafts('readwrite', `put(${JSON.stringify(entry)})`);
    await win.webContents.reload(); await delay(1200); win.show(); win.focus();
    await js(`document.querySelector('button.mobile-document').click();undefined`); await delay(900);
    const shown = await js(`document.querySelector('[aria-label="シナリオ本文"]').innerText`);
    assert.ok(shown.includes('TODO') && shown.includes('鍵') && !shown.includes('[['), shown);
    // The chip is short; its memo is read out and opens in a sheet.
    assert.equal(await js(`document.querySelector('.todo-pin').getAttribute('aria-label')`), 'TODO: 扉の場所');
    await js(`(()=>{const editor=document.querySelector('[aria-label="シナリオ本文"]');editor.focus();const range=document.createRange();range.setStart(editor.querySelector('p'),0);range.collapse(true);getSelection().removeAllRanges();getSelection().addRange(range);})()`); await delay(200);
    await js(`document.execCommand('insertText',false,'追記');undefined`); await delay(1500);
    const saved = (await drafts('readonly', `get('seed')`)).doc;
    assert.deepEqual(saved.content.content[0].content, [text('追記扉は[[鍵]]で開く[TODO: 扉の場所]')]);
    assert.deepEqual(saved.content.content[1].content, [text('[TODO]')]);
    assert.ok(saved.markdown.includes('追記扉は[[鍵]]で開く[TODO: 扉の場所]'), saved.markdown);
    assert.deepEqual(saved.library, library);
    assert.ok(!/"(todoPin|libraryRef)"/.test(JSON.stringify(saved)));
    assert.deepEqual(errors, []);
    console.log('Library mobile smoke test passed');
    app.exit(0);
  } catch (error) { console.error(error); app.exit(1); }
});
