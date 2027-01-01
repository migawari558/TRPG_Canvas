const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

const output = path.resolve('.test-output/compact-ui');
app.setPath('userData', path.join(output, `profile-${Date.now()}`));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  try {
    await fs.mkdir(output, { recursive: true });
    const win = new BrowserWindow({ width: 1100, height: 650, show: false, webPreferences: { sandbox: true, contextIsolation: true } });
    const errors = [];
    win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
    const js = async code => { const value = await win.webContents.executeJavaScript(code, true); await delay(100); return value; };
    await win.loadFile(path.resolve(process.env.TEST_DIST || 'dist', 'index.html'), { query: { testStorage: '1' } });
    await delay(1000); win.show(); win.focus();

    const topbarHeight = await js(`document.querySelector('.topbar').getBoundingClientRect().height`);
    const toolbar = await js(`(() => {
      const el = document.querySelector('.editor-toolbar');
      const last = el.querySelector('button:last-of-type');
      const originalScroll = el.scrollLeft;
      el.scrollLeft = el.scrollWidth;
      const endReachable = last.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1;
      el.scrollLeft = originalScroll;
      return { height: el.getBoundingClientRect().height, controlHeight: el.clientHeight, endReachable };
    })()`);
    assert.ok(topbarHeight <= 44, `topbar is ${topbarHeight}px`);
    assert.ok(toolbar.controlHeight <= 40 && toolbar.height <= 52, `editor toolbar is ${toolbar.height}px with ${toolbar.controlHeight}px for controls`);
    assert.ok(toolbar.endReachable, 'The last formatting button must be reachable by horizontal scrolling');
    // The scenario is named once, in the topbar; nothing else sits between it and the manuscript.
    const chrome = () => js(`(()=>{const bar=document.querySelector('.topbar').getBoundingClientRect(),title=document.querySelector('.topbar .title-input').getBoundingClientRect(),system=document.querySelector('.topbar .system-name-input').getBoundingClientRect();return {gap:document.querySelector('.work-area').getBoundingClientRect().top-bar.bottom,titles:document.querySelectorAll('.title-input').length,sideBySide:system.left>=title.right,barHeight:bar.height}})()`);
    for (const view of ['editor', 'flow', 'relations', 'editor']) {
      await js(`document.querySelector('.app-rail [data-view="${view}"]').click()`);
      const layout = await chrome();
      assert.ok(layout.gap < 1 && layout.titles === 1 && layout.sideBySide && layout.barHeight <= 44, `${view}: ${JSON.stringify(layout)}`);
    }
    await js(`Array.from(document.querySelectorAll('button')).find(button => button.textContent.trim() === '表示設定').click()`);
    assert.equal(await js(`document.querySelector('[aria-label="メニュー・目次の文字サイズ"]').min`), '70');
    await js(`(()=>{const input=document.querySelector('[aria-label="メニュー・目次の文字サイズ"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,75);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    assert.equal(await js(`document.querySelector('.app').style.getPropertyValue('--ui-scale')`), '0.75');
    assert.equal(await js(`JSON.parse(localStorage.getItem('trpg-appearance')).uiScale`), 75);
    assert.deepEqual(errors, []);
    console.log('PASS: compact short-screen chrome, scenario details in the topbar for every view, and 70% UI scale');
    app.exit(0);
  } catch (error) { console.error(error); app.exit(1); }
});
