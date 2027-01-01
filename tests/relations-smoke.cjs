// Mounts the relationship map by itself and drives it with real mouse and keyboard input.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const output = path.join(root, '.test-output/relations');
const harness = path.join(root, '.test-output/D-harness');
const dist = path.join(root, '.test-output/D-dist');
app.setPath('userData', path.join(output, `profile-${Date.now()}`));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

const html = `<!doctype html><html lang="ja"><head><meta charset="UTF-8"/><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"/></head><body style="margin:0"><div id="root"></div><script type="module" src="./main.jsx"></script></body></html>`;
const entry = `import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import RelationMap from '../../src/relations/RelationMap.jsx';
import { desktopThemeVariables } from '../../src/desktop-themes.mjs';
import '../../src/style.css';
import '../../src/appearance.css';
import '../../src/desktop.css';
const theme = new URLSearchParams(location.search).get('theme') || 'forest';
window.__changes = 0; window.__opened = [];
function Harness() {
  const [library, setLibrary] = useState(() => JSON.parse(sessionStorage.getItem('library') || 'null') || { items: [], future: 1 });
  window.__library = library;
  return <div className="app" data-theme={theme} style={{ ...desktopThemeVariables(theme, {}), display: 'flex', height: '100vh' }}>
    <RelationMap library={library} onChange={next => { window.__changes++; window.__library = next; sessionStorage.setItem('library', JSON.stringify(next)); setLibrary(next); }} onOpenItem={id => window.__opened.push(id)}/>
  </div>;
}
createRoot(document.getElementById('root')).render(<Harness/>);
`;

app.whenReady().then(async () => {
  try {
    await fs.mkdir(output, { recursive: true });
    await fs.mkdir(harness, { recursive: true });
    await fs.writeFile(path.join(harness, 'index.html'), html);
    await fs.writeFile(path.join(harness, 'main.jsx'), entry);
    execFileSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', harness, '--config', path.join(root, 'vite.config.js'), '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], { cwd: root, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'inherit' });

    const win = new BrowserWindow({ width: 980, height: 700, useContentSize: true, show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    global.diagnose = async () => { console.log(await win.webContents.executeJavaScript(`JSON.stringify({focus:document.hasFocus(),active:document.activeElement.outerHTML.slice(0,120),changes:window.__changes,links:window.__library.relations?.links,editor:!!document.querySelector('.relation-editor'),events:window.__events})`)); await fs.writeFile(path.join(output, 'failure.png'), (await win.webContents.capturePage()).toPNG()); };
    const errors = [];
    win.webContents.on('console-message', event => { if (event.level === 'error' || event.level === 'warning') errors.push(event.message); });
    const js = async code => { const result = await win.webContents.executeJavaScript(code, true); await delay(100); return result; };
    const send = event => win.webContents.sendInputEvent(event);
    const key = async keyCode => { send({ type: 'keyDown', keyCode }); if (keyCode === 'Enter') send({ type: 'char', keyCode: '\r' }); send({ type: 'keyUp', keyCode }); await delay(200); };
    const type = async text => { await win.webContents.insertText(text); await delay(150); };
    const center = selector => js(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`);
    const click = async (point, clickCount = 1) => {
      send({ type: 'mouseMove', ...point });
      for (let count = 1; count <= clickCount; count++) { send({ type: 'mouseDown', button: 'left', clickCount: count, ...point }); send({ type: 'mouseUp', button: 'left', clickCount: count, ...point }); }
      await delay(250);
    };
    const drag = async (from, to) => {
      send({ type: 'mouseMove', ...from }); await delay(80);
      send({ type: 'mouseDown', button: 'left', clickCount: 1, ...from });
      for (let step = 1; step <= 8; step++) { send({ type: 'mouseMove', button: 'left', modifiers: ['leftButtonDown'], x: Math.round(from.x + (to.x - from.x) * step / 8), y: Math.round(from.y + (to.y - from.y) * step / 8) }); await delay(30); }
      send({ type: 'mouseUp', button: 'left', clickCount: 1, ...to }); await delay(350);
    };
    const button = text => js(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}).click()`);
    const library = () => js('window.__library');
    const links = async () => (await library()).relations.links.map(link => [link.source, link.target, link.label]);
    const shot = async name => { await delay(250); await fs.writeFile(path.join(output, name), (await win.webContents.capturePage()).toPNG()); };
    const load = async theme => { await win.loadFile(path.join(dist, 'index.html'), { query: { theme } }); await delay(900); await js(`window.__events=[];['mousedown','mouseup','keydown','blur'].forEach(t=>addEventListener(t,e=>window.__events.push([t,e.key||String(e.target.className?.baseVal??e.target.className).slice(0,40),e.clientX,e.clientY]),true))`); };

    // Other windows on the desktop must not decide whether the page has focus.
    await load('forest'); win.showInactive(); win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await shot('empty.png');

    // Add NPCs with inline naming; nothing is written before a name is confirmed.
    await button('NPCを追加'); await delay(300);
    assert.equal(await js(`document.activeElement.getAttribute('aria-label')`), 'NPCの名前');
    await js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))`);
    assert.equal(await js('window.__changes'), 0, 'IME confirm does not commit');
    await type('灯台守の老人'); await key('Enter');
    await button('NPCを追加'); await delay(300); await type('港の娘'); await key('Enter');
    await button('NPCを追加'); await delay(300); await key('Escape');
    let data = await library();
    assert.deepEqual(data.items.map(item => [item.kind, item.title]), [['npc', '灯台守の老人'], ['npc', '港の娘']]);
    assert.equal(data.future, 1);
    const [a, b] = data.items.map(item => item.id);
    const node = id => `.react-flow__node[data-id="${id}"]`;
    await button('全体を表示'); await delay(400);

    // Drag from a side of one card onto another, then type the label at once.
    const connect = async (from, side, to) => {
      send({ type: 'mouseMove', ...await center(node(from)) }); await delay(150);
      await drag(await center(`${node(from)} .react-flow__handle-${side}`), await center(node(to)));
    };
    await connect(a, 'top', b);
    assert.equal(await js(`document.activeElement.getAttribute('aria-label')`), '関係', 'the label field opens at once');
    await type('幼なじみ'); await key('Enter');
    await connect(b, 'bottom', a); await type('恨んでいる'); await key('Enter');
    assert.deepEqual(await links(), [[a, b, '幼なじみ'], [b, a, '恨んでいる']]);
    const boxes = await js(`[...document.querySelectorAll('.relation-label')].map(n=>n.getBoundingClientRect().toJSON())`);
    assert.equal(boxes.length, 2);
    const [one, two] = boxes;
    assert.ok(one.right <= two.left || two.right <= one.left || one.bottom <= two.top || two.bottom <= one.top, 'labels do not overlap');
    await shot('forest.png');

    // Reverse through the editor, then leave it with Escape.
    const label = text => center(`.relation-label[title="${text}"]`);
    await click(await label('幼なじみ'));
    await shot('forest-editor.png');
    await button('向きを逆に'); await delay(200);
    assert.deepEqual((await links())[0], [b, a, '幼なじみ']);
    await button('向きを逆に'); await delay(200);
    await click(await label('恨んでいる'));
    await js(`document.querySelector('[aria-label="関係"]').focus()`); await type('？'); await key('Escape');
    assert.deepEqual((await links())[1], [b, a, '恨んでいる']);

    // A drag saves once, when it stops, and survives a reload.
    const before = await js('window.__changes'), start = await center(node(a));
    await drag(start, { x: start.x + 40, y: start.y + 190 });
    assert.equal(await js('window.__changes'), before + 1);
    data = await library();
    assert.ok(data.relations.positions[a].y > 100, JSON.stringify(data.relations.positions));
    assert.ok(!/"(measured|selected|dragging)"/.test(JSON.stringify(data)));
    const saved = data.relations.positions[a];
    await load('forest');
    assert.deepEqual((await library()).relations.positions[a], saved);

    // Delete key removes the selected line; one step brings it back.
    await click(await label('恨んでいる'));
    await key('Delete');
    assert.equal((await links()).length, 1);
    await shot('forest-undo.png');
    await button('元に戻す'); await delay(200);
    assert.equal((await links()).length, 2);

    // Delete never removes an NPC; double click and Enter open an item.
    const count = await js('window.__changes');
    await click(await center(node(b))); await key('Delete');
    assert.equal(await js('window.__changes'), count);
    await key('Enter'); await click(await center(node(a)), 2);
    assert.deepEqual([...new Set(await js('window.__opened'))].sort(), [a, b].sort());

    // Information cards come through the picker and can leave the map again.
    await js(`(()=>{const l=window.__library;sessionStorage.setItem('library',JSON.stringify({...l,items:[...l.items,{id:'info1',kind:'info',title:'沈没船の記録',body:'十年前の嵐の夜のこと。',tags:[]}]}))})()`);
    await load('simple-black');
    assert.equal(await js(`document.querySelectorAll('.react-flow__node').length`), 2);
    await button('カードを追加'); await delay(200);
    await shot('black-picker.png');
    await click(await center('[data-pick="info1"]'));
    assert.equal(await js(`document.querySelectorAll('.react-flow__node').length`), 3);
    await button('全体を表示'); await delay(300);
    await connect('info1', 'left', a); await type('目撃者'); await key('Enter');
    await shot('black.png');
    await click(await center(node('info1'))); await key('Delete');
    data = await library();
    assert.equal(data.items.length, 3);
    assert.equal(data.relations.positions.info1, undefined);
    assert.equal(data.relations.links.length, 2);
    await button('元に戻す'); await delay(300);
    assert.equal((await library()).relations.links.length, 3);

    assert.deepEqual(errors, []);
    console.log('Relation map smoke test passed');
    app.exit(0);
  } catch (error) { console.error(error); await global.diagnose?.(); app.exit(1); }
});
