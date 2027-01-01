const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const output = path.resolve('.test-output/info-blocks');
app.setPath('userData', path.join(output, `profile-${Date.now()}`));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  try {
    await fs.mkdir(output, { recursive: true });
    const win = new BrowserWindow({ width: 1440, height: 900, show: false, webPreferences: { sandbox: true, contextIsolation: true } });
    const errors = [];
    win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
    const js = async code => { const result = await win.webContents.executeJavaScript(code, true); await delay(120); return result; };
    const key = async (keyCode, modifiers = []) => {
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
      if (keyCode === 'Enter' && !modifiers.length) win.webContents.sendInputEvent({ type: 'char', keyCode: '\r' });
      win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
      await delay(120);
    };
    const type = async text => { for (const keyCode of text) win.webContents.sendInputEvent({ type: 'char', keyCode }); await delay(150); };
    const click = name => js(`[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||b.textContent)===${JSON.stringify(name)}).click()`);
    const blocks = () => js(`[...document.querySelectorAll('.paper .tiptap > *')].map(n=>[n.tagName,[...n.querySelectorAll('p')].map(p=>p.textContent).join('|')||n.textContent])`);
    await win.loadFile(path.resolve(process.env.TEST_DIST || 'dist', 'index.html'), { query: { testStorage: '1' } });
    await delay(1000); win.show(); win.focus(); win.webContents.focus();

    // Start from an empty scenario so that the typed blocks are the whole manuscript.
    await js(`document.querySelector('.brand').click()`); await delay(300);
    await js(`[...document.querySelectorAll('.dashboard-actions button')].at(-1).click()`);
    await js(`(()=>{const i=document.querySelector('[aria-label="新規シナリオのタイトル"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'枠');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await click('作成する'); await delay(700);
    await js(`document.querySelector('.paper .tiptap').focus()`);
    await type('> A');
    await key('Enter', ['control', 'shift']); await type('B');
    await key('Enter', ['control']); await type('> C');
    assert.deepEqual(await blocks(), [['BLOCKQUOTE', 'A'], ['BLOCKQUOTE', 'B'], ['BLOCKQUOTE', 'C']], 'Typing "> " right after a block starts a separate one');
    assert.equal(await js(`document.querySelectorAll('.info-block-continue').length`), 1);
    await js(`document.querySelector('.info-block-continue').click()`); await type('D');
    assert.deepEqual((await blocks()).at(-1), ['BLOCKQUOTE', 'D']);
    await delay(900);
    assert.ok(!(await js(`JSON.stringify(Object.values(localStorage))`)).includes('別の共有情報を続ける'), 'The helper button never enters the manuscript');
    await key('Enter', ['control']); await type('!!! E');
    await js(`document.querySelector('.info-block-continue').click()`); await type('F');
    assert.deepEqual((await blocks()).slice(-2).map(item => item[0]), ['ASIDE', 'ASIDE']);
    await key('Enter', ['control']); await type('# H1'); await key('Enter'); await type('## H2');
    await delay(500);
    for (const level of ['h1', 'h2']) assert.ok(await js(`parseFloat(getComputedStyle(document.querySelector('.paper .tiptap ${level}')).borderBottomWidth)>.5`), level);
    await fs.writeFile(path.join(output, 'blocks.png'), (await win.webContents.capturePage()).toPNG());

    // The outline setting applies at once and again after a restart.
    assert.equal(await js(`document.querySelectorAll('.outline-item').length`), 2);
    await click('表示設定'); await click('目次の初期表示：すべて閉じる');
    assert.equal(await js(`document.querySelectorAll('.outline-item').length`), 1);
    await js(`document.querySelector('.modal-close').click()`);
    await delay(900); await win.webContents.reload(); await delay(1000);
    await js(`document.querySelector('.brand').click()`); await delay(300);
    await js(`[...document.querySelectorAll('.scenario-card')].find(card=>card.querySelector('h2').textContent==='枠').click()`); await delay(700);
    assert.equal(await js(`document.querySelectorAll('.outline-item').length`), 1);
    assert.equal(await js(`document.querySelectorAll('.outline-toggle[aria-expanded="false"]').length`), 1);

    await click('表示設定'); await click('このテーマをもとに作る');
    await click('共有情報の背景 #162c2b'); await click('GMメモの背景 #f8e1df'); await click('テーマを保存');
    assert.equal(await js(`getComputedStyle(document.querySelector('.paper blockquote')).backgroundColor`), 'rgb(22, 44, 43)');
    assert.equal(await js(`getComputedStyle(document.querySelector('.paper .gm-note')).backgroundColor`), 'rgb(248, 225, 223)');
    await js(`document.querySelector('.modal-close').click()`); await delay(200);
    await fs.writeFile(path.join(output, 'custom-colors.png'), (await win.webContents.capturePage()).toPNG());

    // In the exported page the first line sits level with the copy button.
    const { exportHtml } = await import(pathToFileURL(path.resolve('src/export.mjs')));
    const quote = text => ({ type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
    const doc = { title: 'T', markdown: '', flow: { nodes: [], edges: [] }, content: { type: 'doc', content: [quote('表題'), quote('長い文'.repeat(80))] } };
    const measure = copyButtons => win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(exportHtml(doc, { copyButtons }))}`).then(() => js(`(()=>{const q=document.querySelector('blockquote'),r=document.createRange();r.selectNodeContents(q.querySelector('p'));return r.getBoundingClientRect().top-q.getBoundingClientRect().top})()`));
    const plain = await measure(false), withButton = await measure(true);
    assert.ok(Math.abs(plain - withButton) < 1, `${plain} / ${withButton}`);
    assert.ok(await js(`(()=>{const boxes=[...document.querySelectorAll('.copy-block')];return boxes.every(box=>{const b=box.querySelector('button').getBoundingClientRect(),r=document.createRange();r.selectNodeContents(box.querySelector('p'));return [...r.getClientRects()].every(t=>t.right<=b.left||t.top>=b.bottom-4||t.bottom<=b.top)})})()`), 'Text flows around the copy button');
    assert.deepEqual(errors, []);
    console.log('Info block smoke test passed');
    app.exit(0);
  } catch (error) { console.error(error); app.exit(1); }
});
