// Home screen: compact scenario cards and the writing calendar with a seeded history.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const output = path.resolve(__dirname, '../.test-output/home');
app.setPath('userData', path.join(output, `profile-${Date.now()}`));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

app.whenReady().then(async () => {
  let win;
  try {
    await fs.mkdir(output, { recursive: true });
    win = new BrowserWindow({ width: 1440, height: 940, useContentSize: true, show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    const errors = [];
    win.webContents.on('console-message', event => { if (event.level === 'error') { errors.push(event.message); console.error(event.message); } });
    const js = async code => { const value = await win.webContents.executeJavaScript(code, true); await delay(60); return value; };
    const key = async code => { for (const type of ['keyDown', 'keyUp']) win.webContents.sendInputEvent({ type, keyCode: code }); await delay(80); };
    const shot = async name => { await delay(250); await fs.writeFile(path.join(output, `${name}.png`), (await win.webContents.capturePage()).toPNG()); };
    const reload = async () => { win.webContents.reload(); await delay(1000); await js(`document.querySelector('.brand').click();undefined`); await delay(350); };
    await win.loadFile(path.resolve(process.env.TEST_DIST || path.join(__dirname, '../dist'), 'index.html'), { query: { testStorage: '1' } });
    await delay(1100); win.showInactive(); win.webContents.focus();
    // Other windows on the desktop must not decide whether key and focus events arrive.
    win.webContents.debugger.attach('1.3'); await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await js('localStorage.clear()'); await reload();
    assert.equal(await js(`document.querySelector('.daily-count').textContent`), '今日 0字');
    assert.equal(await js(`document.querySelectorAll('.calendar-day:not([data-level="0"])').length`), 0);
    assert.equal(await js(`document.querySelectorAll('.scenario-card').length`), 1);
    await shot('forest-1440-one-empty');

    // A record in the old shape gains a history without losing today or the streak.
    await js(`(()=>{const d=new Date(),k=x=>x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');const y=new Date(d.getFullYear(),d.getMonth(),d.getDate()-1,12);localStorage.setItem('trpg-typing-days',JSON.stringify({day:k(d),count:1230,base:2,baseDay:k(y)}));})()`);
    await reload();
    assert.equal(await js(`document.querySelector('.daily-count').textContent`), '今日 1,230字 · 3日連続');
    assert.match(await js(`document.querySelector('.calendar-day.today').getAttribute('aria-label')`), /^\d+月\d+日　1,230字$/);
    assert.equal(await js(`document.querySelector('.calendar-day.today').dataset.level`), '2');

    await js(`(()=>{const k=x=>x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');const now=new Date(),days={},values=[0,0,220,800,1700,3600,0,450];
      for(let i=0;i<300;i++){const v=values[(i*7+(i>>3))%values.length];if(v)days[k(new Date(now.getFullYear(),now.getMonth(),now.getDate()-i,12))]=v;}
      localStorage.setItem('trpg-typing-days',JSON.stringify({day:k(now),count:1230,base:2,baseDay:k(new Date(now.getFullYear(),now.getMonth(),now.getDate()-1,12)),days}));
      const key='trpg-canvas-documents-v1',all=JSON.parse(localStorage.getItem(key)),original=Object.values(all)[0];
      const titles=['灯台守の不在','潮騒の図書館','長い長いとても長いタイトルのシナリオ、霧に沈んだ港町と七つの鐘をめぐる調査記録・改訂第三版','月蝕の晩餐会','白い研究所','夏祭りの夜に','A','地下鉄の終点','森の奥の郵便局','硝子の温室','最終列車'];
      titles.forEach((title,i)=>{const id=crypto.randomUUID();all[id]={doc:{...original.doc,id,title,systemName:i%3?'新クトゥルフ神話TRPG':'',subtitle:i%4===1?'':'現代の港町 / 2〜3人',characterCount:i*1234,updatedAt:new Date(2026,11,20-i).toISOString()},revision:crypto.randomUUID()};});
      localStorage.setItem(key,JSON.stringify(all));})()`);

    for (const theme of ['forest', 'simple-black', 'sakura']) for (const [width, height] of [[1440, 940], [980, 700]]) {
      win.setContentSize(width, height);
      await js(`localStorage.setItem('trpg-appearance',JSON.stringify({theme:'${theme}',fontSize:17,uiScale:100}));undefined`);
      await reload();
      const layout = await js(`(()=>{const cards=[...document.querySelectorAll('.scenario-card')].map(c=>c.getBoundingClientRect()),frame=document.querySelector('.dashboard');return {count:cards.length,columns:cards.filter(c=>Math.abs(c.top-cards[0].top)<1).length,heights:new Set(cards.map(c=>Math.round(c.height))).size,width:cards[0].width,top:cards[0].top,bottom:cards[0].bottom,overflow:frame.scrollWidth-frame.clientWidth,weeks:document.querySelector('.calendar-row').children.length-1}})()`);
      console.log(theme, width, JSON.stringify(layout));
      assert.equal(layout.count, 12);
      assert.equal(layout.heights, 1, 'equal card heights');
      assert.ok(layout.width >= 239, 'cards stay readable');
      assert.ok(width === 1440 ? layout.columns === 4 : layout.columns >= 2 && layout.columns <= 3, 'columns');
      assert.ok(layout.bottom < height, 'scenarios start above the fold');
      assert.ok(layout.overflow <= 0, 'no horizontal scrollbar');
      assert.ok(width === 1440 ? layout.weeks === 53 : layout.weeks >= 40, 'weeks');
      await shot(`${theme}-${width}-many`);
    }

    // One tab stop; arrows move by day and week; the tooltip follows focus.
    win.setContentSize(1440, 940); await reload();
    assert.equal(await js(`document.querySelectorAll('.calendar-card [tabindex="0"]').length`), 1);
    const day = () => js(`document.activeElement.dataset.day`);
    await js(`document.querySelector('.calendar-day.today').focus();undefined`);
    const today = await day();
    await key('Left'); const week = await day();
    assert.equal((new Date(today) - new Date(week)) / 86400000, 7);
    await key('Right'); assert.equal(await day(), today);
    await key('Home'); const first = await day(); assert.ok(first < week);
    await key('Down'); assert.equal((new Date(await day()) - new Date(first)) / 86400000, 1);
    assert.ok(await js(`!!document.querySelector('.calendar-tip')`), 'tooltip on focus');
    assert.equal(await js(`document.querySelectorAll('.calendar-card [tabindex="0"]').length`), 1);
    await shot('sakura-1440-tooltip-start');
    await key('End'); await shot('sakura-1440-tooltip-today');
    assert.match(await js(`document.querySelector('.calendar-summary').textContent`), /直近53週間で書いた日は\d+日/);

    // At a phone's content width it shows fewer weeks and never scrolls sideways.
    await js(`document.querySelector('.writing-calendar').style.width='328px';undefined`); await delay(200);
    assert.deepEqual(await js(`(()=>{const f=document.querySelector('.writing-calendar'),c=f.querySelector('.calendar-card'),today=c.querySelector('.calendar-day.today').getBoundingClientRect();return [f.scrollWidth<=f.clientWidth,c.scrollWidth<=c.clientWidth,today.right<=c.getBoundingClientRect().right,c.querySelector('.calendar-row').children.length-1]})()`), [true, true, true, 20]);
    await js(`document.querySelector('.calendar-day.today').focus();undefined`); await shot('sakura-narrow-calendar');
    await reload();

    // Delete appears for the keyboard as well as the pointer, and still asks first.
    await js(`document.querySelector('.scenario-card').focus();undefined`); await delay(100);
    assert.equal(await js(`getComputedStyle(document.querySelector('.scenario-delete')).opacity`), '1');
    assert.equal(await js(`getComputedStyle(document.querySelectorAll('.scenario-delete')[5]).opacity`), '0');
    await shot('sakura-1440-delete-focus');
    await key('Tab');
    assert.ok(await js(`document.activeElement.classList.contains('scenario-delete')`), 'delete is the next tab stop');
    await js(`document.activeElement.click();undefined`); await delay(200);
    assert.ok(await js(`!!document.querySelector('[role="dialog"]')`));

    // Another window's write shows up without a reload and is kept.
    await js(`(()=>{const v=JSON.parse(localStorage.getItem('trpg-typing-days'));v.count=5000;localStorage.setItem('trpg-typing-days',JSON.stringify(v));dispatchEvent(new StorageEvent('storage',{key:'trpg-typing-days'}));})()`);
    await delay(100);
    assert.match(await js(`document.querySelector('.daily-count').textContent`), /^今日 5,000字/);
    assert.deepEqual(errors, []);
    console.log('PASS: home cards and writing calendar');
    win.destroy(); app.exit(0);
  } catch (error) { console.error(error); win?.destroy(); app.exit(1); }
});
