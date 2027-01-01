// The phone's touch routes: TODO sheets, "@" and speaker names while composing, 続けて追加,
// the panel, 相関図, Back/Esc and the writing record. No saved data may be lost on the way.
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const output = path.resolve('.test-output/mobile-touch');
const dist = path.resolve(process.env.TEST_DIST || path.join(__dirname, '../.test-output/mobile-dist'));
app.setPath('userData', path.join(output, `profile-${Date.now()}`));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

const text = value => ({ type: 'text', text: value });
const p = value => ({ type: 'paragraph', content: value ? [text(value)] : [] });
const library = {
  future: 'kept',
  items: [
    { id: 'n1', kind: 'npc', title: '水城はるか', body: '港の古書店主。', tags: [] },
    { id: 'n2', kind: 'npc', title: '灯台守', body: '', tags: [] },
    { id: 'i1', kind: 'info', title: '古い航海日誌', body: '三日分がない。', tags: ['灯台'], extra: 1 }
  ],
  relations: { positions: { n1: { x: 0, y: 0 }, n2: { x: 40, y: 200 } }, links: [] }
};
const content = { type: 'doc', content: [
  p('一行目[TODO: 日付を決める]'),
  p('二行目'),
  { type: 'blockquote', content: [p('共有の内容')] },
  p('末尾')
] };
const seed = { key: 'seed', doc: { id: 'seed', version: 1, title: '端末の確認', markdown: '', writingNotes: '## 覚え書き', futureField: { a: 1 }, updatedAt: new Date().toISOString(), flow: { nodes: [], edges: [] }, library, content } };

app.whenReady().then(async () => {
  try {
    await fs.mkdir(output, { recursive: true });
    const win = new BrowserWindow({ width: 360, height: 740, useContentSize: true, show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    const errors = [];
    win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
    const js = async code => { const result = await win.webContents.executeJavaScript(code, true).catch(() => { throw new Error(`failed: ${code}\n${errors.join('\n')}`); }); await delay(120); return result; };
    const until = async (code, why = code) => { for (let i = 0; i < 40; i++) { if (await win.webContents.executeJavaScript(code, true)) return; await delay(80); } throw new Error(`timeout: ${why}\n${errors.join('\n')}`); };
    const cdp = (method, params) => win.webContents.debugger.sendCommand(method, params);
    // A real finger: touch events, from which Chromium makes the mouse events and the click.
    async function tapAt(x, y) {
      await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await delay(250);
    }
    async function tap(expression) {
      await until(`!!(${expression})`);
      const box = await js(`(()=>{const e=${expression};e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height}})()`);
      assert.ok(box.w > 0 && box.h > 0, `not visible: ${expression}`);
      await tapAt(box.x, box.y);
    }
    const q = selector => `document.querySelector(${JSON.stringify(selector)})`;
    const named = label => q(`[aria-label="${label}"]`);
    const byText = (selector, value) => `Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find(e=>e.textContent.includes(${JSON.stringify(value)}))`;
    const compose = async value => { await cdp('Input.imeSetComposition', { text: value, selectionStart: value.length, selectionEnd: value.length }); await delay(200); };
    const type = async value => { await cdp('Input.insertText', { text: value }); await delay(150); };
    const drafts = (mode, action) => js(`new Promise((resolve,reject)=>{const open=indexedDB.open('trpg-canvas-mobile',1);open.onupgradeneeded=()=>open.result.createObjectStore('drafts',{keyPath:'key'});open.onsuccess=()=>{const tx=open.result.transaction('drafts',${JSON.stringify(mode)}),request=tx.objectStore('drafts').${action};tx.oncomplete=()=>{open.result.close();resolve(request.result)};tx.onerror=()=>reject(tx.error)}})`);
    const saved = async () => { await delay(1000); return (await drafts('readonly', `get('seed')`)).doc; };
    const savedText = async () => JSON.stringify((await saved()).content);
    const capture = async name => fs.writeFile(path.join(output, `${name}.png`), (await win.webContents.capturePage()).toPNG());
    // Puts the caret after `after` inside the manuscript, as a tap there would.
    const caret = after => js(`(()=>{const root=${named('シナリオ本文')};root.focus();const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;while((node=walker.nextNode())){const at=node.data.indexOf(${JSON.stringify(after)});if(at>=0){const range=document.createRange();range.setStart(node,at+${after.length});range.collapse(true);getSelection().removeAllRanges();getSelection().addRange(range);return true;}}return false;})()`);

    await win.loadFile(path.join(dist, 'index.html')); await delay(800);
    await drafts('readwrite', `put(${JSON.stringify(seed)})`);
    await win.webContents.reload(); await delay(900);
    win.show(); win.focus();
    win.webContents.debugger.attach('1.3');
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    await tap(q('button.mobile-document')); await until(`!!${named('シナリオ本文')}`); await delay(500);

    // 1. TODO chips open a sheet: read, edit, cancel.
    assert.equal(await js(`${q('.todo-pin')}.textContent`), 'TODO');
    await tap(q('.todo-pin'));
    assert.equal(await js(`${named('TODOのメモ')}.querySelector('input').value`), '日付を決める');
    assert.notEqual(await js(`document.activeElement.tagName`), 'INPUT', 'reading a memo must not bring up the keyboard');
    await capture('memo');
    assert.equal(await js('window.trpgBack()'), true);
    assert.equal(await js(`!!${q('.mobile-memo-sheet')}`), false);
    await tap(q('.todo-pin'));
    await js(`(()=>{const i=${q('.mobile-memo-sheet input')};i.focus();i.select();})()`);
    await type('捨てる変更');
    await tap(byText('.mobile-memo-sheet button', 'キャンセル'));
    assert.ok((await savedText()).includes('[TODO: 日付を決める]'));
    await tap(q('.todo-pin'));
    await js(`(()=>{const i=${q('.mobile-memo-sheet input')};i.focus();i.select();})()`);
    await type('日付は三十年前');
    await tap(byText('.mobile-memo-sheet button', '保存'));
    assert.ok((await savedText()).includes('[TODO: 日付は三十年前]'));

    // Inserting while composing keeps the composed text exactly.
    await caret('二行目'); await compose('へんかんまえ');
    await tap(named('TODOピンを置く（Ctrl+Shift+M）'));
    await until(`!!${q('.mobile-memo-sheet')}`, 'memo sheet for the new pin');
    await until(`document.activeElement===${q('.mobile-memo-sheet input')}`, 'new pin focuses its field');
    await type('続きを書く');
    await tap(byText('.mobile-memo-sheet button', '保存'));
    assert.ok((await savedText()).includes('二行目へんかんまえ[TODO: 続きを書く]'), await savedText());

    // Panel: the TODO list counts, jumps and completes.
    assert.equal(await js(`${q('.mobile-nav-count')}.textContent`), '2');
    await tap(named('執筆メモを開く'));
    assert.ok(await js(`${q('.writing-notes-editor')}.textContent.includes('覚え書き')`), 'the notes open first, with their text');
    await tap(named('執筆メモ：ひな形'));
    assert.ok(await js(`(()=>{const m=${q('.menu-list')},r=m.getBoundingClientRect();return m.closest('.mobile-app')&&r.top>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1})()`), 'the outline template menu stays on screen');
    await capture('template-menu');
    await js(`document.activeElement.blur();window.dispatchEvent(new Event('resize'))`); await delay(200);
    await tap(q('[data-tab=todo]'));
    assert.equal(await js(`document.querySelectorAll('.panel-row').length`), 2);
    await capture('panel-todo');
    await tap(byText('.panel-actions button', '完了'));
    assert.equal(await js(`!!${q('.mobile-drawer.notes')}`), true, 'completing keeps the panel open');
    assert.equal(await js(`document.querySelectorAll('.panel-row').length`), 1);
    await tap(q('.panel-row-main'));
    assert.equal(await js(`!!${q('.mobile-drawer')}`), false);
    assert.ok(!(await savedText()).includes('日付は三十年前'));

    // 3. "@" offers names from composed text, and changes nothing until tapped.
    await caret('末尾'); await type('@'); await compose('はる');
    await until(`!!${byText('.mobile-picker [role=option]', '水城はるか')}`, 'picker while composing');
    assert.ok(await js(`${named('シナリオ本文')}.textContent.includes('末尾@はる')`));
    await capture('picker');
    await tap(byText('.mobile-picker [role=option]', '水城はるか'));
    await until(`!${q('.mobile-picker')}`);
    assert.ok((await savedText()).includes('末尾[[水城はるか]]'), await savedText());
    await type('と＠'); await compose('古い');
    await tap(byText('.mobile-picker [role=option]', '古い航海日誌'));
    await delay(400);
    assert.ok((await savedText()).includes('末尾[[水城はるか]]と[[古い航海日誌]]'), await savedText());
    // The chip opens its information in a sheet.
    await tap(q('.library-ref:not(.npc)'));
    assert.ok(await js(`${named('参照の情報')}.textContent.includes('三日分がない')`));
    const escape = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 };
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...escape }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...escape }); await delay(200);
    assert.equal(await js(`!!${named('参照の情報')}`), false, 'Esc closes the sheet');
    // The route that does not need "@".
    await caret('一行目');
    await tap(q('summary[aria-label="挿入"]'));
    await tap(byText('.mobile-format-grid button', '情報を呼び出す'));
    await tap(byText('.mobile-list button', '灯台守'));
    await delay(300);
    assert.ok((await savedText()).includes('一行目[[灯台守]]'));

    // Speaker names, offered while the field is composing.
    await caret('末尾'); await tap(named('セリフを追加'));
    await until(`document.activeElement===${named('セリフの話者名')}`);
    await compose('はる');
    await until(`!!${byText('.speaker-suggestions button', '水城はるか')}`, 'speaker suggestions while composing');
    await tap(byText('.speaker-suggestions button', '水城はるか'));
    await delay(400);
    await type('いらっしゃい');
    assert.ok((await savedText()).includes('"speaker":"水城はるか"'), await savedText());

    // The next speaker goes straight on the next line.
    await tap(named('次の人のセリフを続ける'));
    await until(`document.activeElement===[...document.querySelectorAll('[aria-label="セリフの話者名"]')].at(-1) && document.activeElement.value===''`, 'next speaker');
    await type('灯台守');
    for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await delay(300); await type('待っていたよ');
    const talk = (await saved()).content.content.filter(node => node.type === 'dialogue').slice(-2);
    assert.deepEqual(talk.map(node => node.attrs.speaker), ['水城はるか', '灯台守'], JSON.stringify(talk));

    // 5. Another information block without a blank line.
    await caret('共有の内容');
    await tap(named('別の共有情報を続ける'));
    await type('次の枠');
    const blocks = (await saved()).content.content.filter(node => node.type === 'blockquote');
    assert.equal(blocks.length, 2, JSON.stringify(blocks));

    // 4. 相関図 by touch.
    await js('document.activeElement.blur()');
    await tap(byText('.mobile-nav button', '相関図')); await delay(700);
    const node = id => q(`.react-flow__node[data-id="${id}"]`);
    await tap(byText('.relation-toolbar button', '線を引く'));
    await tap(node('n1')); await tap(node('n2'));
    await until(`!!${named('関係の編集')}`);
    await js(`${named('関係')}.focus()`); await type('幼なじみ');
    await tap(byText('.relation-editor button', '保存'));
    let links = (await saved()).library.relations.links;
    assert.deepEqual(links.map(link => [link.source, link.target, link.label]), [['n1', 'n2', '幼なじみ']]);
    await capture('relations');
    await tap(q('.relation-label'));
    await tap(byText('.relation-editor button', '向きを逆に'));
    assert.equal(await js('window.trpgBack()'), true);
    assert.equal((await saved()).library.relations.links[0].source, 'n2');
    await tap(named('元に戻す（相関図）'));
    assert.equal((await saved()).library.relations.links[0].source, 'n1', 'undo restores the direction');
    await tap(q('.relation-label'));
    await tap(byText('.relation-editor button', '削除'));
    assert.equal((await saved()).library.relations.links.length, 0);
    await tap(named('元に戻す（相関図）'));
    assert.equal((await saved()).library.relations.links.length, 1);
    // Drag a card with a finger.
    const from = await js(`(()=>{const r=${node('n2')}.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let step = 1; step <= 6; step++) await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + step * 12, y: from.y + step * 8 }] });
    await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await delay(300);
    assert.notDeepEqual((await saved()).library.relations.positions.n2, { x: 40, y: 200 }, 'the card moved');
    await tap(byText('.relation-toolbar button', 'NPCを追加'));
    await js(`${named('NPCの名前')}.focus()`); await type('新しい人物');
    await tap(byText('.mobile-sheet-actions button', '追加'));
    await tap(byText('.relation-toolbar button', 'カードを追加'));
    await tap(byText('.relation-picker-list button', '古い航海日誌'));
    const after = (await saved()).library;
    assert.ok(after.items.some(item => item.title === '新しい人物' && item.kind === 'npc'));
    assert.ok(after.relations.positions.i1);

    // Back: from another mode to 本文, then home.
    assert.equal(await js('window.trpgBack()'), true);
    assert.equal(await js(`${byText('.mobile-nav button', '本文')}.getAttribute('aria-pressed')`), 'true');
    assert.equal(await js('window.trpgBack()'), true);
    await until(`!!${q('.mobile-library')}`, 'Back returns home');
    assert.equal(await js('window.trpgBack()'), false, 'nothing left to close: Android may leave');

    // 7. The phone keeps its own record and shows the calendar.
    const record = await js(`JSON.parse(localStorage.getItem('trpg-typing-days'))`);
    assert.ok(record?.count > 0, JSON.stringify(record));
    assert.ok(await js(`${q('.writing-calendar')}.textContent.includes('今日')`));
    assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'));
    await capture('home');

    // Nothing was lost, and nothing unknown to older releases was saved.
    const final = (await drafts('readonly', `get('seed')`)).doc;
    assert.deepEqual(final.futureField, { a: 1 });
    assert.equal(final.writingNotes, '## 覚え書き');
    assert.equal(final.library.future, 'kept');
    assert.equal(final.library.items.find(item => item.id === 'i1').extra, 1);
    assert.ok(!/"(todoPin|libraryRef)"/.test(JSON.stringify(final)));

    // Writing feel, and every theme readable.
    await tap(named('スマホの設定'));
    assert.deepEqual(await js(`Array.from(document.querySelectorAll('.typing-settings [role=switch]'),e=>e.getAttribute('aria-label'))`), ['今の段落に集中', '枠がふわっと開く']);
    await tap(named('今の段落に集中'));
    await tap(named('設定を閉じる'));
    await tap(q('button.mobile-document')); await until(`!!${named('シナリオ本文')}`); await delay(400);
    await caret('二行目');
    await until(`!!${q('.typing-focus .typing-current')}`, 'paragraph focus');
    assert.equal(await js(`!!${q('.typing-caret')}`), false, 'no drawn caret on the phone');
    await js('document.activeElement.blur()');

    const { mobileTheme } = await import('../src/mobile/mobile-themes.mjs');
    const { themes } = await import('../src/themes.mjs');
    const light = color => [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
    const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
    for (const { id } of themes) {
      const colors = mobileTheme(id).colors;
      for (const [fore, back] of [['text', 'paper'], ['text', 'panel'], ['muted', 'paper'], ['muted', 'panel'], ['muted', 'bg'], ['accent', 'paper'], ['accent', 'soft'], ['onAccent', 'accent'], ['heading', 'paper'], ['subheading', 'paper']]) {
        assert.ok(ratio(colors[fore], colors[back]) >= 4.5, `${id}: ${fore} on ${back} is ${ratio(colors[fore], colors[back]).toFixed(2)}`);
      }
    }

    // Touch targets, tablet side panel, landscape and the largest text.
    const small = () => js(`Array.from(document.querySelectorAll('.mobile-header button,.mobile-nav button,.editor-toolbar button,.editor-toolbar summary,.mobile-drawer button')).filter(e=>e.getClientRects().length&&!e.closest('details:not([open]) .mobile-format-options,.mobile-toolbar-strip')).map(e=>[e.getAttribute('aria-label')||e.textContent,Math.round(e.getBoundingClientRect().width),Math.round(e.getBoundingClientRect().height)]).filter(([,w,h])=>w<43||h<43)`);
    assert.deepEqual(await small(), []);
    await tap(named('執筆メモを開く'));
    for (const tab of ['npc', 'info', 'todo', 'notes']) { await tap(q(`[data-tab=${tab}]`)); assert.deepEqual(await small(), [], tab); }
    await tap(named('パネルを閉じる'));
    win.webContents.debugger.detach();
    win.setContentSize(800, 1000); await delay(400);
    await js(`${named('執筆メモを開く')}.click()`);
    const panel = await js(`(()=>{const r=${q('.mobile-drawer.notes')}.getBoundingClientRect();return{w:r.width,right:r.right,h:r.height,view:innerWidth}})()`);
    assert.ok(panel.w <= 401 && Math.abs(panel.right - panel.view) < 2, JSON.stringify(panel));
    await capture('tablet-panel');
    await js(`${named('パネルを閉じる')}.click()`);
    await capture('tablet-body');
    await js(`localStorage.setItem('trpg-mobile-design',JSON.stringify({theme:'simple-black',fontSize:24,defaultsVersion:2}))`);
    win.setContentSize(740, 360);
    await win.webContents.reload(); await delay(900);
    await js(`${q('button.mobile-document')}.click()`); await until(`!!${named('シナリオ本文')}`); await delay(500);
    assert.ok(await js(`(()=>{const a=${q('.editor-toolbar')}.getBoundingClientRect(),b=${q('.mobile-nav')}.getBoundingClientRect(),s=${q('.editor-scroll')}.getBoundingClientRect();return a.bottom<=b.top+1&&s.bottom<=a.top+1&&b.bottom<=innerHeight+1&&document.documentElement.scrollWidth<=innerWidth})()`));
    await capture('landscape-24px');

    assert.deepEqual(errors, []);
    console.log('PASS: touch TODO, "@"/speaker while composing, 続けて追加, 相関図, Back/Esc, writing record, data kept, themes, tablet and landscape');
    app.exit(0);
  } catch (error) { console.error(error); app.exit(1); }
});
