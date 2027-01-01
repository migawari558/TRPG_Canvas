const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const output = path.resolve('.test-output/typing');
app.setPath('userData', path.join(output, `profile-${Date.now()}`));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  try {
    await fs.mkdir(output, { recursive: true });
    const win = new BrowserWindow({ width: 980, height: 700, show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    const errors = [];
    win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
    const js = async code => { const result = await win.webContents.executeJavaScript(code, true); await delay(80); return result; };
    const key = async (keyCode, modifiers = []) => {
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
      if (keyCode === 'Enter' && !modifiers.length) win.webContents.sendInputEvent({ type: 'char', keyCode: '\r' });
      win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
      await delay(120);
    };
    const type = async text => { for (const keyCode of text) win.webContents.sendInputEvent({ type: 'char', keyCode }); await delay(220); };
    const click = name => js(`[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||b.textContent.trim())===${JSON.stringify(name)}).click()`);
    const closeModal = async () => { await js(`document.querySelector('.modal-close').click()`); await js(`document.querySelector('.paper .tiptap').focus()`); await delay(250); };
    const toggle = async (...names) => { await click('表示設定'); for (const name of names) await js(`document.querySelector('[role="switch"][aria-label="${name}"]').click()`); await closeModal(); };
    const caretOn = () => js(`!!document.querySelector('.paper .typing-caret-on>.typing-caret')`);
    // Distance between the drawn caret and where the browser itself has the selection.
    const caretError = () => js(`(()=>{const c=document.querySelector('.typing-caret').getBoundingClientRect(),s=getSelection(),r=s.getRangeAt(0).getClientRects()[0]||(s.anchorNode.nodeType===1?s.anchorNode:s.anchorNode.parentElement).getBoundingClientRect();return {x:Math.abs(c.left+1-r.left),y:Math.abs(c.top-r.top),h:c.height}})()`);
    const assertCaret = async label => {
      assert.ok(await caretOn(), `${label}: drawn caret shown`);
      const error = await caretError();
      assert.ok(error.x <= 2 && error.y <= 5 && error.h > 10, `${label}: ${JSON.stringify(error)}`);
    };
    const entrances = () => js(`document.getAnimations().filter(a=>a.id==='typing-block-entrance').length`);
    const opacities = () => js(`[...document.querySelectorAll('.paper .tiptap>*')].map(n=>Number(getComputedStyle(n).opacity))`);

    const index = path.resolve(process.env.TEST_DIST || path.join(__dirname, '../dist'), 'index.html');
    await win.loadFile(index, { query: { testStorage: '1' } });
    await delay(1000); win.show(); win.focus(); win.webContents.focus();
    const client = win.webContents.debugger;
    client.attach('1.3');
    await client.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

    await js(`document.querySelector('.brand').click()`); await delay(300);
    assert.equal(await js(`document.querySelector('.daily-count').textContent`), '今日 0字', 'The record is findable before writing');
    await js(`[...document.querySelectorAll('.dashboard-actions button')].at(-1).click()`);
    await js(`(()=>{const i=document.querySelector('[aria-label="新規シナリオのタイトル"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'書き心地');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await click('作成する'); await delay(700);
    await js(`document.querySelector('.paper .tiptap').focus()`); await delay(200);
    assert.ok(await caretOn(), 'An empty manuscript still has a caret');

    // Caret position: typing, new line, wrapped line, arrows, Home and End.
    await type('abcdef'); await assertCaret('typing');
    await key('Left'); await key('Left'); await assertCaret('arrows');
    await key('End'); await key('Enter'); await assertCaret('empty paragraph');
    await type('あ'.repeat(90)); await assertCaret('wrapped line');
    // At a wrap the DOM range is ambiguous, so compare with the paragraph's last visual line.
    const lineOffset = () => js(`(()=>{const c=document.querySelector('.typing-caret').getBoundingClientRect(),p=[...document.querySelectorAll('.paper .tiptap>p')].at(-1),r=document.createRange();r.selectNodeContents(p);const last=[...r.getClientRects()].at(-1);return {left:c.left+1-last.left,right:c.left+1-last.right,y:Math.abs(c.top-last.top)}})()`);
    await key('Home');
    let place = await lineOffset();
    assert.ok(Math.abs(place.left) <= 2 && place.y <= 5, `home: ${JSON.stringify(place)}`);
    await key('End');
    place = await lineOffset();
    assert.ok(Math.abs(place.right) <= 2 && place.y <= 5, `end: ${JSON.stringify(place)}`);
    assert.equal(await js(`getComputedStyle(document.querySelector('.paper .tiptap')).caretColor`), 'rgba(0, 0, 0, 0)');

    // Japanese composition and selections fall back to the native caret.
    await client.sendCommand('Input.imeSetComposition', { text: 'にほんご', selectionStart: 4, selectionEnd: 4 });
    await delay(150);
    assert.equal(await caretOn(), false, 'native caret while composing');
    assert.notEqual(await js(`getComputedStyle(document.querySelector('.paper .tiptap')).caretColor`), 'rgba(0, 0, 0, 0)');
    await client.sendCommand('Input.insertText', { text: '日本語' }); await delay(200);
    await assertCaret('after composition');
    assert.ok(await js(`document.querySelector('.paper .tiptap').textContent.endsWith('日本語')`));
    await key('Left', ['shift']);
    assert.equal(await caretOn(), false, 'range selection');
    await key('Right');
    await client.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await delay(150);
    assert.equal(await caretOn(), false, 'reduced motion');
    await client.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await delay(150);
    await js(`document.querySelector('.title-input').focus()`); await delay(100);
    assert.equal(await caretOn(), false, 'blur');
    await js(`document.querySelector('.paper .tiptap').focus()`); await delay(200);

    // Block entrance plays when the author creates a block, never on undo or redo.
    await key('End'); await key('Enter'); await type('>');
    win.webContents.sendInputEvent({ type: 'char', keyCode: ' ' }); await delay(20);
    assert.equal(await entrances(), 1, 'entrance on a new block');
    await delay(300); await type('info');
    assert.equal(await entrances(), 0);
    await key('Z', ['control']); await key('Z', ['control']); await key('Z', ['control', 'shift']);
    assert.equal(await entrances(), 0, 'undo and redo stay still');

    // Focus dim.
    await toggle('今の段落に集中'); await delay(300);
    let values = await opacities();
    assert.equal(values.filter(value => value === 1).length, 1, `one block is clear: ${values}`);
    assert.ok(values.filter(value => value === .5).length === values.length - 1, String(values));
    await fs.writeFile(path.join(output, 'focus.png'), (await win.webContents.capturePage()).toPNG());
    await key('A', ['control']); await delay(300);
    values = await opacities();
    assert.ok(values.every(value => value === 1), 'no dimming with a range selection');
    await key('Right'); await key('Right');

    // Typewriter scrolling follows typing, and leaves the mouse wheel alone.
    await toggle('書く行を中央に', '打鍵音');
    await key('End', ['control']);
    for (let i = 0; i < 14; i++) { await key('Enter'); }
    await type('line');
    const offset = () => js(`(()=>{const c=document.querySelector('.typing-caret').getBoundingClientRect(),s=document.querySelector('.editor-scroll').getBoundingClientRect();return (c.top+c.height/2)-(s.top+s.height/2)})()`);
    assert.ok(Math.abs(await offset()) < 6, `centred: ${await offset()}`);
    await assertCaret('after typewriter scrolling');
    await js(`(()=>{const s=document.querySelector('.editor-scroll');s.scrollTo({top:s.scrollTop-150,behavior:'instant'})})()`); await delay(300);
    assert.ok(Math.abs(await offset() - 150) < 8, 'scrolling by hand is not undone');
    await assertCaret('after scrolling by hand');
    await fs.writeFile(path.join(output, 'typewriter.png'), (await win.webContents.capturePage()).toPNG());

    // Settings: one list, volume only with sound on, and everything survives a restart.
    await click('表示設定');
    assert.equal(await js(`document.querySelectorAll('.typing-settings [role="switch"]').length`), 5);
    assert.ok(await js(`!!document.querySelector('[aria-label="打鍵音の音量"]')`));
    await click('試し聞き');
    await js(`document.querySelector('.typing-settings').scrollIntoView()`); await delay(200);
    await fs.writeFile(path.join(output, 'settings.png'), (await win.webContents.capturePage()).toPNG());
    await closeModal(); await delay(900);
    await win.webContents.reload(); await delay(1200);
    assert.deepEqual(await js(`JSON.parse(localStorage.getItem('trpg-typing'))`), { caret: true, focus: true, typewriter: true, blockEntrance: true, sound: true, volume: 40 });

    // Today's count appears on the home screen only.
    assert.equal(await js(`document.querySelector('.statusbar').textContent.includes('今日')`), false);
    await js(`document.querySelector('.brand').click()`); await delay(400);
    const line = await js(`document.querySelector('.daily-count')?.textContent`);
    assert.match(line || '', /^今日 \d[\d,]*字$/, 'count on the dashboard');
    const count = Number(line.replace(/\D/g, ''));
    // abcdef, 90 kana, 日本語 and "line"; whatever undo took back is subtracted.
    assert.ok(count >= 103 && count <= 107, line);
    await fs.writeFile(path.join(output, 'dashboard.png'), (await win.webContents.capturePage()).toPNG());
    // Opening a scenario is not writing.
    await js(`[...document.querySelectorAll('.scenario-card')].find(card=>card.querySelector('h2').textContent==='書き心地').click()`); await delay(900);
    await js(`document.querySelector('.brand').click()`); await delay(400);
    assert.equal(await js(`document.querySelector('.daily-count').textContent`), line);
    assert.deepEqual(errors, []);
    console.log('Typing smoke test passed');
    app.exit(0);
  } catch (error) { console.error(error); app.exit(1); }
});
