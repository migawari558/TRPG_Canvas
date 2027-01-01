// Runs the real electron/main.cjs with the main and plot windows in an isolated folder.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const output = path.resolve(__dirname, `../.test-output/plot-window-${Date.now()}`);
const dist = path.resolve(process.env.TEST_DIST || path.join(__dirname, '../dist'));
fs.mkdirSync(output, { recursive: true });
app.setPath('userData', path.join(output, 'profile'));
app.setPath('documents', output);
const loadFile = BrowserWindow.prototype.loadFile;
BrowserWindow.prototype.loadFile = function (file, options) { return loadFile.call(this, path.join(dist, path.basename(file)), options); };
require('../electron/main.cjs');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const folder = path.join(output, 'TRPG Canvas');
const files = () => fs.readdirSync(folder).filter(name => name.endsWith('.trpg.json')).map(name => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')));
const saved = title => files().find(doc => doc.title === title);
const labels = title => saved(title).flow.nodes.map(node => node.data.label);
const js = (window, code) => window.webContents.executeJavaScript(code, true);
async function until(check, message) {
  // Poll gently: reading a file just as it is replaced can fail the atomic rename on Windows.
  for (let i = 0; i < 40; i++) { if (await check()) return; await delay(200); }
  throw new Error(`timed out: ${message}`);
}
const has = (window, selector) => js(window, `!!document.querySelector(${JSON.stringify(selector)})`);
const click = (window, text) => js(window, `[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||b.textContent.trim())===${JSON.stringify(text)}).click()`);
const type = (window, label, value) => js(window, `(()=>{const el=document.querySelector('[aria-label=${JSON.stringify(label)}]');el.focus();const proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
let main;
const plotWindow = () => BrowserWindow.getAllWindows().find(window => window !== main);
async function openPlot() {
  await click(main, '別ウィンドウで開く');
  await until(async () => plotWindow() && !plotWindow().webContents.isLoading() && await has(plotWindow(), '.flow-view'), 'plot window');
  await delay(300);
  return plotWindow();
}

app.whenReady().then(async () => {
  try {
    await until(() => (main = BrowserWindow.getAllWindows()[0]) && !main.webContents.isLoading(), 'main window');
    const errors = [];
    const watch = window => window.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
    watch(main);
    app.on('browser-window-created', (_event, window) => watch(window));
    await until(() => has(main, '.title-input'), 'sample scenario');
    const first = await js(main, `document.querySelector('.title-input').value`);
    await js(main, `document.querySelector('.app-rail [data-view=flow]').click()`);
    await delay(400);
    // The plot stays inside the main window unless a separate one is asked for.
    const alone = () => assert.equal(BrowserWindow.getAllWindows().length, 1, 'no second window');
    await until(() => has(main, '.flow-view'), 'plot inside the main window');
    await click(main, 'シーンを追加'); await delay(200);
    await type(main, 'シーン名', '本体のシーン');
    await until(() => labels(first).includes('本体のシーン'), 'saved from the main window');
    await js(main, `document.querySelector('.app-rail [data-view=editor]').click()`); await delay(200);
    await js(main, `document.querySelector('.app-rail [data-view=flow]').click()`);
    await until(() => has(main, '.flow-view'), 'rail entry opens it in place');
    alone();
    let plot = await openPlot();
    // Returning from the plot window keeps what was still being typed.
    await click(plot, 'シーンを追加'); await delay(200);
    plot.focus();
    await type(plot, 'シーンのタグ', '窓から戻す');
    await js(main, `document.querySelector('.app-rail [data-view=editor]').click()`); await delay(200);
    await click(plot, '元のウィンドウに戻す').catch(() => {});
    await until(async () => !plotWindow() && await has(main, '.flow-view'), 'back in the main window from the plot window');
    await until(() => saved(first).flow.nodes.some(node => node.data.tags?.includes('窓から戻す')), 'tag kept on return');
    alone();
    plot = await openPlot();
    assert.ok(await js(main, `document.querySelector('.plot-placeholder').textContent.includes('別ウィンドウで開いています')`));
    assert.equal(await has(main, '.flow-view'), false, 'only one editor at a time');
    assert.deepEqual(await js(plot, 'Object.keys(window.canvas)'), ['plot'], 'the plot window has no file access');
    assert.equal(await js(plot, `window.open('https://example.com') === null`), true);
    assert.ok(await js(plot, `document.querySelector('.flow-heading').textContent.includes(${JSON.stringify(first)})`));
    assert.equal(await js(plot, `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('別ウィンドウ'))`), false);

    await click(plot, 'シーンを追加'); await delay(200);
    await type(plot, 'シーン名', '別窓のシーン');
    await until(() => labels(first).includes('別窓のシーン'), 'autosave of a plot edit');
    await type(plot, 'シーン名', '保存キーのシーン');
    await js(plot, `window.dispatchEvent(new KeyboardEvent('keydown',{key:'s',ctrlKey:true,bubbles:true}))`);
    await until(() => labels(first).includes('保存キーのシーン'), 'Ctrl+S in the plot window');

    // Leaving the scenario right after an edit that the plot has not committed yet.
    plot.focus();
    await type(plot, 'シーンのタグ', '切替前タグ');
    await click(main, 'マイシナリオ');
    await until(() => has(plot, '.plot-idle'), 'idle plot on the dashboard');
    assert.ok(saved(first).flow.nodes.some(node => node.data.tags?.includes('切替前タグ')), 'pending tag saved before switching');
    const firstFlow = JSON.stringify(saved(first).flow);

    await js(main, `[...document.querySelectorAll('.dashboard-actions button')].at(-1).click()`); await delay(200);
    await type(main, '新規シナリオのタイトル', '二本目');
    await click(main, '作成する');
    await until(async () => await has(plot, '.flow-view') && await js(plot, `document.querySelector('.flow-heading').textContent.includes('二本目')`), 'plot follows the new scenario');
    assert.equal(BrowserWindow.getAllWindows().length, 2, 'switching reuses the window');
    assert.equal(await js(plot, `document.querySelectorAll('.scene-node').length`), 0);
    await click(plot, 'シーンを追加'); await delay(200);
    await type(plot, 'シーン名', '二本目のシーン');
    await until(() => saved('二本目') && labels('二本目').includes('二本目のシーン'), 'edit goes to the new scenario');
    assert.equal(JSON.stringify(saved(first).flow), firstFlow, 'the previous scenario is untouched');

    // Bringing the plot back commits the field that is still focused.
    plot.focus();
    await type(plot, 'シーンのタグ', '戻す前タグ');
    await js(main, `document.querySelector('.app-rail [data-view=flow]').click()`); await delay(200);
    await click(main, 'ここに戻す');
    await until(() => !plotWindow() && has(main, '.flow-view'), 'plot back in the main window');
    await until(() => saved('二本目').flow.nodes[0].data.tags?.includes('戻す前タグ'), 'tag kept');

    plot = await openPlot();
    await js(plot, `document.querySelector('.node-label').click()`); await delay(200);
    await type(plot, 'シーン名', '閉じる直前');
    plot.close();
    await until(() => !plotWindow() && has(main, '.flow-view'), 'closing the plot returns editing');
    assert.ok(await js(main, `document.querySelector('.flow-view').textContent.includes('閉じる直前')`));

    // Closing the main window with an unconfirmed IME conversion still in the plot.
    plot = await openPlot();
    await js(plot, `document.querySelector('.node-label').click()`); await delay(200);
    plot.focus(); await delay(200);
    await js(plot, `(()=>{const el=document.querySelector('[aria-label="シーン名"]');el.focus();el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'変換中のまま終了');el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));})()`);
    app.once('will-quit', event => {
      event.preventDefault();
      try {
        assert.deepEqual(labels('二本目'), ['変換中のまま終了']);
        assert.equal(JSON.stringify(saved(first).flow), firstFlow);
        assert.equal(files().length, 2, 'no conflict copies');
        assert.deepEqual(errors, []);
        console.log('PASS: plot window edits are saved, follow the open scenario, and survive bringing back, closing and quitting');
        app.exit(0);
      } catch (error) { console.error(error); app.exit(1); }
    });
    main.close();
    await delay(8000);
    throw new Error('the app did not quit');
  } catch (error) { console.error(error); app.exit(1); }
});
