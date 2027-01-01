const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const output = path.resolve('.test-output/library');
const dist = path.resolve(process.env.TEST_DIST || path.join(__dirname, '../dist'));
app.setPath('userData', path.join(output, `profile-${Date.now()}`));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  try {
    await fs.mkdir(output, { recursive: true });
    const win = new BrowserWindow({ width: 1440, height: 900, show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    const errors = [];
    win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
    const js = async code => { const result = await win.webContents.executeJavaScript(code, true).catch(error => { throw new Error(`${error.message}\nin: ${code}\n${errors.join('\n')}`); }); await delay(120); return result; };
    const key = async (keyCode, modifiers = []) => {
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
      if (keyCode === 'Enter' && !modifiers.length) win.webContents.sendInputEvent({ type: 'char', keyCode: '\r' });
      win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
      await delay(150);
    };
    const type = async text => { for (const keyCode of text) { win.webContents.sendInputEvent({ type: 'char', keyCode }); await delay(15); } await delay(200); };
    const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
    const click = async selector => { await js(`${q(selector)}.click();undefined`); };
    const clickText = (selector, text) => js(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>e.textContent.includes(${JSON.stringify(text)})).click();undefined`);
    const fill = (selector, value) => js(`(()=>{const e=${q(selector)};Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    const saved = async () => { await delay(1100); return JSON.parse(await js(`JSON.stringify(Object.values(JSON.parse(localStorage.getItem('trpg-canvas-documents-v1'))).find(x=>x.doc.title==='参照').doc)`)); };
    const manuscript = () => js(`${q('.paper .tiptap')}.innerText`);
    const noChipNodes = doc => assert.ok(!/"(todoPin|libraryRef)"/.test(JSON.stringify(doc)), 'No new node type reaches the saved file');
    const shot = async name => fs.writeFile(path.join(output, name), (await win.webContents.capturePage()).toPNG());

    await win.loadFile(path.join(dist, 'index.html'), { query: { testStorage: '1' } });
    await delay(1000); win.show(); win.focus(); win.webContents.focus();
    // Other windows on the desktop must not decide whether focus events fire.
    win.webContents.debugger.attach('1.3'); await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await js(`${q('.brand')}.click();undefined`); await delay(300);
    await js(`[...document.querySelectorAll('.dashboard-actions button')].at(-1).click();undefined`);
    await fill('[aria-label="新規シナリオのタイトル"]', '参照');
    await clickText('button', '作成する'); await delay(800);
    await js(`${q('.paper .tiptap')}.focus();undefined`);

    // Typing a note, and inserting one from the keyboard.
    await type('# 灯台'); await key('Enter');
    await type('港[TODO: 時刻を決める]。'); await key('Enter');
    await key('m', ['control', 'shift']); await delay(300);
    assert.equal(await js(`document.activeElement.getAttribute('aria-label')`), 'TODOのメモ', 'A new pin opens its editor');
    await type('地図'); await key('Enter');
    assert.equal(await js(`document.querySelectorAll('.paper .todo-pin').length`), 2);
    await js(`document.querySelectorAll('.paper .todo-pin')[1].click();undefined`); await delay(300);
    await fill('[aria-label="TODOのメモ"]', '取り消す'); await key('Escape');
    let doc = await saved();
    noChipNodes(doc);
    assert.ok(doc.markdown.includes('[TODO: 時刻を決める]') && doc.markdown.includes('[TODO: 地図]'), doc.markdown);
    assert.ok(JSON.stringify(doc.content).includes('港[TODO: 時刻を決める]。'), 'Notes are ordinary text in the file');

    // A memo that is still being typed is saved by Ctrl+S.
    await js(`document.querySelectorAll('.paper .todo-pin')[1].click();undefined`); await delay(300);
    await fill('[aria-label="TODOのメモ"]', '地図を描く'); await key('s', ['control']); await delay(300);
    assert.ok((await saved()).markdown.includes('[TODO: 地図を描く]'));
    await key('Escape');

    // Autosave leaves a half-typed memo alone, so Escape still cancels it.
    await type('x'); await js(`document.querySelectorAll('.paper .todo-pin')[1].click();undefined`);
    await fill('[aria-label="TODOのメモ"]', '書きかけ'); await delay(1200);
    assert.equal(await js(`!!${q('.todo-editor')}`), true);
    assert.ok(!(await saved()).markdown.includes('書きかけ'), 'Autosave does not commit the memo');
    await key('Escape');
    assert.ok((await saved()).markdown.includes('[TODO: 地図を描く]'));

    // Code blocks must not swallow pins.
    await js(`(()=>{const p=document.querySelectorAll('.paper .todo-pin')[1].closest('p');const r=document.createRange();r.setStart(p,0);r.collapse(true);getSelection().removeAllRanges();getSelection().addRange(r);})()`);
    await click('[aria-label="挿入"]'); await delay(150); await click('[aria-label="コードブロック"]'); await delay(300);
    assert.ok((await saved()).markdown.includes('[TODO: 地図を描く]'), 'A pin survives the change into a code block');
    await click('[aria-label="挿入"]'); await delay(150); await click('[aria-label="コードブロック"]'); await delay(300);

    // TODO tab: list, jump, complete, undo.
    await delay(600); await click('[role="tab"][aria-label^="TODO"]'); await delay(300);
    assert.equal(await js(`${q('[role="tab"][aria-selected="true"]')}.getAttribute('aria-label')`), 'TODO（2件）');
    assert.equal(await js(`document.querySelectorAll('.panel-list .panel-row').length`), 2);
    assert.ok(await js(`${q('.panel-list .panel-row')}.textContent.includes('灯台')`), 'Nearest heading');
    await click('.panel-list .panel-row-main'); await delay(500);
    assert.equal(await js(`getSelection().anchorNode.parentElement.closest('.tiptap')!==null`), true);
    await shot('todo.png');
    await click('[aria-label="完了: 時刻を決める"]'); await delay(500);
    assert.equal(await js(`document.querySelectorAll('.paper .todo-pin').length`), 1);
    assert.equal(await js(`document.querySelectorAll('.panel-list .panel-row').length`), 1);
    await key('z', ['control']); await delay(500);
    assert.equal(await js(`document.querySelectorAll('.paper .todo-pin').length`), 2, 'Completion is undone by Ctrl+Z');

    // Library item, then an @ reference to it.
    await js(`${q('[role="tab"][aria-selected="true"]')}.focus();undefined`); await key('Right');
    assert.equal(await js(`document.activeElement.getAttribute('aria-label')`), 'NPC', 'Arrow keys move between tabs');
    await clickText('.info-add', 'NPCを追加'); await delay(200);
    assert.equal(await js(`${q('.item-form [aria-label="種類"]')}.value`), 'npc');
    await fill('.item-form [aria-label="名前"]', '水城遥');
    await fill('.item-form [aria-label="内容"]', '灯台守の娘'); await fill('.item-form [aria-label="タグ"]', '港、人物');
    await clickText('.item-form button', '保存'); await delay(300);
    assert.ok(await js(`${q('.panel-list')}.textContent.includes('本文に未登場')`));
    await js(`${q('.paper .tiptap')}.focus();undefined`); await key('End', ['control']); await key('Enter');
    await type('mail a@b.jp'); assert.equal(await js(`!!${q('.library-picker')}`), false, 'An address does not open the picker');
    await key('Enter'); await type('主人は@水');
    assert.equal(await js(`${q('.library-picker [aria-selected="true"]')}.textContent.includes('水城遥')`), true);
    await key('Enter'); await delay(600);
    assert.equal(await js(`!!${q('.library-picker')}`), false);
    assert.equal(await js(`document.querySelectorAll('.paper .library-ref.npc').length`), 1, 'A character is linked to the library');
    assert.equal(await js(`getComputedStyle(${q('.paper .library-ref.npc')}).textDecorationLine`), 'none', 'and looks like ordinary text');
    assert.ok((await manuscript()).includes('主人は水城遥'));
    assert.ok(!(await js(`${q('.panel-list')}.textContent.includes('本文に未登場')`)));
    await type('、鍵は＠灰原');
    assert.ok(await js(`${q('.library-picker')}.textContent.includes('新しく登録')`));
    await key('Down'); await key('Tab'); await delay(400);
    await click('[role="tab"][aria-label="情報"]'); await delay(200);
    assert.equal(await js(`${q('.panel-list')}.textContent.includes('灰原')`), true);
    assert.equal(await js(`!!${q('[aria-label="情報を検索"]')}`), false, 'Search opens from its icon');
    doc = await saved(); noChipNodes(doc);
    assert.ok(doc.markdown.includes('主人は[[水城遥]]、鍵は[[灰原]]'), doc.markdown);
    assert.equal(doc.library.items.length, 2);

    // Tag filter.
    await click('[role="tab"][aria-label="NPC"]'); await delay(200);
    await clickText('.info-add', 'NPCを追加'); await delay(200);
    await fill('.item-form [aria-label="名前"]', '店主'); await fill('.item-form [aria-label="内容"]', '一\n二\n三\n四\n五');
    await clickText('.item-form button', '保存'); await delay(300);
    assert.ok(await js(`!!${q('.item-expand')}`), 'A long body can be expanded');
    await clickText('.info-filter button', '#港'); await delay(200);
    assert.equal(await js(`document.querySelectorAll('.panel-list > li').length`), 1);
    await clickText('.info-filter button', '#港'); await delay(200);

    // Renaming information or a character renames its references.
    await click('[role="tab"][aria-label="情報"]'); await delay(200);
    await click('[aria-label="編集: 灰原"]'); await delay(200);
    await fill('.item-form [aria-label="名前"]', '灰原の鍵'); await fill('.item-form [aria-label="内容"]', '灯室を開ける'); await clickText('.item-form button', '保存'); await delay(400);
    assert.equal(await js(`${q('.paper .library-ref:not(.npc)')}.textContent`), '灰原の鍵');
    assert.equal(await js(`document.querySelectorAll('.paper .library-ref.unresolved').length`), 0);
    await click('[role="tab"][aria-label="NPC"]'); await delay(200);
    await click('[aria-label="編集: 水城遥"]'); await delay(200);
    await fill('.item-form [aria-label="名前"]', '水城はるか'); await clickText('.item-form button', '保存'); await delay(600);
    assert.ok((await manuscript()).includes('主人は水城はるか'));
    await js(`${q('.paper .library-ref.npc')}.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));undefined`); await delay(200);
    assert.ok(await js(`${q('.ref-popover')}.textContent.includes('灯台守の娘')`), 'Pointing at a character shows who it is');
    // A hand-typed reference to a character is linked once the scenario is opened again.
    await js(`${q('.paper .tiptap')}.focus();undefined`); await key('End', ['control']);
    await type(' [[水城はるか]]'); await delay(200);
    await win.webContents.reload(); await delay(1200);
    await js(`${q('.brand')}.click();undefined`); await delay(300);
    await clickText('.scenario-card', '参照'); await delay(900);
    assert.equal(await js(`${q('.paper .library-ref.npc')}.textContent`), '水城はるか');
    assert.equal(await js(`getComputedStyle(${q('.paper .library-ref.npc')}).textDecorationLine`), 'none');
    assert.equal(await js(`getComputedStyle(${q('.paper .library-ref:not(.npc)')}).borderTopWidth`), '0px');
    assert.ok(JSON.stringify((await saved()).content).includes('[[水城はるか]]'), 'The hand-typed reference stays as written');

    // Speaker suggestions.
    await js(`${q('.paper .tiptap')}.focus();undefined`); await key('End', ['control']); await key('Enter');
    await click('[aria-label="セリフを追加"]'); await delay(500);
    assert.ok(await js(`${q('.speaker-suggestions')}.textContent.includes('水城はるか')`));
    await key('Down'); await key('Enter'); await delay(300);
    assert.equal(await js(`${q('[aria-label="セリフの話者名"]')}.value`), '水城はるか');
    assert.equal(await js(`!!${q('.speaker-suggestions')}`), false);
    await type('ようこそ。');
    assert.ok((await saved()).markdown.includes(':::dialogue 水城はるか'));
    await key('Enter', ['control']); await type('::店番 こんばんは'); await delay(300);
    assert.deepEqual(await js(`[...document.querySelectorAll('[aria-label="セリフの話者名"]')].map(input=>input.value)`), ['水城はるか', '店番']);
    // A conversation: each way to go on starts the next speaker on the very next line.
    const speakers = () => js(`[...document.querySelectorAll('[aria-label="セリフの話者名"]')].map(input=>input.value)`);
    const inSpeaker = () => js(`document.activeElement.getAttribute('aria-label')==='セリフの話者名' && document.activeElement.value===''`);
    await key('Enter', ['control', 'shift']); await delay(400);
    assert.ok(await inSpeaker(), 'Ctrl+Shift+Enter asks who speaks next');
    assert.equal(await js(`${q('.speaker-suggestions button')}.textContent`), '水城はるか', 'The other speaker is offered first');
    await key('Down'); await key('Enter'); await delay(300); await type('お茶をどうぞ。');
    await js(`${q('.info-block-continue')}.click();undefined`); await delay(400);
    assert.ok(await inSpeaker(), 'The button does the same');
    await key('Backspace'); await delay(300);
    assert.deepEqual(await speakers(), ['水城はるか', '店番', '水城はるか'], 'Backspace takes an unused line away');
    await key('Enter'); await type('::店番 どうも。'); await delay(300);
    assert.deepEqual(await speakers(), ['水城はるか', '店番', '水城はるか', '店番'], 'A name on a new line changes the speaker');
    const talk = (await saved()).content.content.slice(-4);
    assert.deepEqual(talk.map(line => [line.type, line.attrs?.speaker, line.content.length]), [['dialogue', '水城はるか', 1], ['dialogue', '店番', 1], ['dialogue', '水城はるか', 1], ['dialogue', '店番', 1]]);
    const gap = await js(`(()=>{const lines=[...document.querySelectorAll('.paper .dialogue')];return lines[1].getBoundingClientRect().top-lines[0].getBoundingClientRect().bottom})()`);
    assert.ok(gap > -1 && gap < 8, `Lines stay together: ${gap}`);
    await shot('conversation.png');
    await js(`document.querySelectorAll('[aria-label="セリフの話者名"]')[0].focus();undefined`); await fill('[aria-label="セリフの話者名"]', '店'); await delay(200);
    assert.ok(await js(`${q('.speaker-suggestions')}.textContent.includes('店番')`), 'Speakers already used are offered');
    await key('Escape'); assert.equal(await js(`!!${q('.speaker-suggestions')}`), false);
    await fill('[aria-label="セリフの話者名"]', '水城はるか'); await key('Enter'); await delay(300);
    await click('[role="tab"][aria-label="情報"]'); await delay(200);
    await js(`${q('.paper .library-ref:not(.npc)')}.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));undefined`); await delay(200);
    assert.ok(await js(`${q('.ref-popover')}.textContent.includes('灯室を開ける')`));
    await shot('info.png');

    // Opening a reference selects its tab and shows the item.
    await click('[role="tab"][aria-label^="TODO"]'); await delay(200);
    await js(`${q('.paper .library-ref:not(.npc)')}.click();undefined`); await delay(500);
    assert.equal(await js(`${q('[role="tab"][aria-selected="true"]')}.getAttribute('aria-label')`), '情報');
    assert.equal(await js(`document.activeElement.textContent`), '灰原の鍵');

    // Reload: chips come back from plain text, and the tab is remembered.
    const before = await manuscript(), stored = await saved();
    await win.webContents.reload(); await delay(1200);
    await js(`${q('.brand')}.click();undefined`); await delay(300);
    await clickText('.scenario-card', '参照'); await delay(900);
    assert.equal(await js(`document.querySelectorAll('.paper .todo-pin').length`), 2);
    assert.equal(await js(`document.querySelectorAll('.paper .library-ref').length`), 3);
    assert.equal(await manuscript(), before);
    assert.equal(await js(`${q('[role="tab"][aria-selected="true"]')}.getAttribute('aria-label')`), '情報');
    assert.deepEqual((await saved()).content, stored.content);

    // Deleting asks first; the chip stays, dashed.
    await click('[role="tab"][aria-label="情報"]'); await delay(200);
    await click('[aria-label="その他: 灰原の鍵"]'); await delay(200);
    await click('[aria-label="削除: 灰原の鍵"]'); await delay(200);
    assert.equal(await js(`document.querySelectorAll('.panel-list > li').length`), 1);
    await clickText('.item-menu button', '削除する'); await delay(400);
    assert.equal(await js(`document.querySelectorAll('.paper .library-ref.unresolved').length`), 1);

    await click('.export-button'); await delay(600);
    assert.ok(await js(`${q('.export-todo-note')}.textContent.includes('2件')`));
    await js(`${q('.modal-close')}.click();undefined`);
    await click('[role="tab"][aria-label="メモ"]');
    assert.ok(await js(`!!${q('[aria-label="執筆メモ"]')} && ${q('[aria-label="執筆メモ"]')}.offsetHeight>50`));
    await js(`${q('[aria-label="執筆メモ"]')}.focus();undefined`); await type('構想メモ');
    assert.equal((await saved()).writingNotes, '構想メモ', 'Notes typed in the panel are saved');
    await click('[role="tab"][aria-label="NPC"]');
    win.setSize(980, 700); await delay(500);
    await js(`${q('.notes-resizer')}.focus();undefined`); for (let i = 0; i < 6; i++) await key('Right');
    assert.equal(await js(`${q('.writing-notes')}.offsetWidth`), 190);
    assert.equal(await js(`(()=>{const p=${q('.writing-notes')}.getBoundingClientRect(),c=${q('.notes-close')}.getBoundingClientRect(),h=${q('.writing-notes-heading')};return c.right<=p.right&&h.scrollWidth<=h.clientWidth&&${q('.panel-name')}.scrollWidth<=${q('.panel-name')}.clientWidth})()`), true, 'The header fits the narrowest panel');
    await shot('compact.png');
    await click('[role="tab"][aria-label^="TODO"]'); await delay(200);
    assert.equal(await js(`${q('.panel-name')}.scrollWidth<=${q('.panel-name')}.clientWidth`), true);
    // A name still being typed on the relationship map is saved by Ctrl+S.
    win.setSize(1440, 900); await delay(400);
    await click('[aria-label="相関図"]'); await delay(700);
    await clickText('.relation-toolbar button', 'NPCを追加'); await delay(400);
    await fill('[aria-label="NPCの名前"]', '船頭'); await key('s', ['control']); await delay(400);
    assert.ok((await saved()).library.items.some(item => item.title === '船頭'));

    // Notes belong to their scenario: undo in another one cannot bring them over.
    await click('[aria-label="本文"]'); await delay(500); await click('[role="tab"][aria-label="メモ"]');
    await click('.brand'); await delay(500);
    await js(`[...document.querySelectorAll('.dashboard-actions button')].at(-1).click();undefined`);
    await fill('[aria-label="新規シナリオのタイトル"]', '別'); await clickText('button', '作成する'); await delay(800);
    await js(`${q('[aria-label="執筆メモ"]')}.focus();undefined`); await key('z', ['control']); await delay(900);
    assert.equal(await js(`${q('[aria-label="執筆メモ"]')}.innerText.trim()`), '');
    await click('.brand'); await delay(500); await clickText('.scenario-card', '参照'); await delay(900);
    assert.equal(await js(`${q('[aria-label="執筆メモ"]')}.innerText.trim()`), '構想メモ');
    await js(`${q('[aria-label="執筆メモ"]')}.focus();undefined`); await key('z', ['control']);
    assert.equal(await js(`${q('[aria-label="執筆メモ"]')}.innerText.trim()`), '構想メモ');

    // Frames in the manuscript are listed apart: for players, and for the GM only.
    await click('.brand'); await delay(500); await clickText('.scenario-card', '霧の向こうの灯台'); await delay(900);
    await js(`${q('.paper .tiptap')}.focus();undefined`); await key('End', ['control']); await key('Enter'); await type('!!! 裏の事情');
    await click('[role="tab"][aria-label="情報"]'); await delay(300);
    const groups = await js(`[...document.querySelectorAll('.info-blocks-list')].map(list=>[list.dataset.blocks,list.querySelector('summary').textContent,list.querySelectorAll('li').length])`);
    const frames = await js(`['blockquote','.gm-note'].map(name=>document.querySelectorAll('.ProseMirror '+name).length)`);
    assert.ok(frames[0] > 0 && frames[1] > 0, `Both kinds are present: ${frames}`);
    assert.deepEqual(groups, [['blockquote', `本文の共有情報${frames[0]}`, frames[0]], ['gmNote', `本文のGMメモ${frames[1]}`, frames[1]]]);
    await js(`document.querySelectorAll('.info-blocks-list').forEach(list=>{list.open=true});undefined`); await delay(200);
    await fs.writeFile(path.join(output, 'block-groups.png'), (await win.webContents.capturePage()).toPNG());

    assert.deepEqual(errors, []);
    console.log('Library smoke test passed');
    app.exit(0);
  } catch (error) { console.error(error); app.exit(1); }
});
