// What is being typed must survive reopening, sync conflicts and Back; each block starts from a clean device.
const {app,BrowserWindow}=require('electron');
const path=require('node:path');const assert=require('node:assert/strict');
app.setPath('userData',path.resolve(`.test-output/mobile-safety/profile-${Date.now()}`));
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const only=process.env.ONLY?.split(',');
app.whenReady().then(async()=>{
 const win=new BrowserWindow({width:360,height:740,useContentSize:true,show:true,webPreferences:{preload:path.resolve('tests/mobile-sync-preload.cjs'),contextIsolation:false,sandbox:true,backgroundThrottling:false}});
 win.webContents.debugger.attach('1.3');
 const js=async code=>{const result=await win.webContents.executeJavaScript(code,true);await delay(120);return result;};
 const until=async(code,message=code)=>{for(let i=0;i<90;i++){if(await js(code))return;await delay(100);}throw new Error(`timeout: ${message}`);};
 const click=label=>js(`(()=>{const all=[...document.querySelectorAll('button,summary')],t=${JSON.stringify(label)};const e=all.find(b=>b.getAttribute('aria-label')===t)||all.find(b=>b.textContent.trim()===t)||all.find(b=>b.textContent.includes(t));if(!e)throw new Error('no button '+t);e.click();})()`);
 const body='[aria-label="シナリオ本文"]';
 const type=text=>js(`(()=>{const root=document.querySelector('${body}'),p=root.querySelectorAll('p'),range=document.createRange();root.focus();range.selectNodeContents(p[p.length-1]);range.collapse(false);getSelection().removeAllRanges();getSelection().addRange(range);document.execCommand('insertText',false,${JSON.stringify(text)});})()`);
 const fill=(selector,text)=>js(`(()=>{const input=document.querySelector(${JSON.stringify(selector)});input.focus();input.select();document.execCommand('insertText',false,${JSON.stringify(text)});})()`);
 const drafts=()=>js(`new Promise(resolve=>{const open=indexedDB.open('trpg-canvas-mobile',1);open.onsuccess=()=>{const all=open.result.transaction('drafts').objectStore('drafts').getAll();all.onsuccess=()=>{open.result.close();resolve(all.result.map(d=>({title:d.doc.title,text:JSON.stringify(d.doc)})));};};})`);
 const copyHas=async word=>(await drafts()).some(d=>d.title.includes('競合コピー')&&d.text.includes(word));
 const status=()=>js(`document.querySelector('.mobile-status').title`);
 async function fresh(){
  if(win.webContents.getURL()){await js(`new Promise(resolve=>{localStorage.clear();const r=indexedDB.deleteDatabase('trpg-canvas-mobile');r.onsuccess=r.onerror=r.onblocked=()=>resolve();})`);}
  await win.loadFile(path.resolve(process.env.TEST_DIST||'.test-output/mobile-dist','index.html'));await delay(400);
  await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true});
  await js(`Object.assign(window.mockProvider.doc,{library:{items:[{id:'a',kind:'npc',title:'灯台守',body:'',tags:[]},{id:'b',kind:'npc',title:'船長',body:'',tags:[]}],relations:{positions:{a:{x:0,y:0},b:{x:0,y:220}},links:[{id:'l',source:'a',target:'b',label:'旧友'}]}}})`);
  await click('ファイルを開く');await until(`!!document.querySelector('${body}')`);await delay(900);
 }
 // A local edit that has not reached the file, then a different change on the other side.
 async function diverge(){await js(`window.mockProvider.offline=true`);await type(' 端末の追記');await delay(1200);}
 async function conflict(){
  await js(`window.mockProvider.offline=false;window.mockProvider.hash='pc-change'`);
  await until(`document.querySelector('.mobile-title').value.includes('競合コピー')`,'no conflict copy');await delay(1200);
 }
 const reopenSame=async()=>{await click('その他のメニュー');await click('スマホの設定');await click('保存先のファイルを開く');await delay(900);};
 const blocks={
  async reopen(){
   await fresh();await type(' AAA');await until(`window.mockProvider.doc.markdown.includes('AAA')`);
   await reopenSame();
   await type(' BBB');await delay(2200);
   assert.ok((await drafts()).some(d=>d.text.includes('BBB')),'reopening the same file: the draft lost new typing');
   assert.ok(await js(`window.mockProvider.doc.markdown.includes('BBB')`),'reopening the same file: the file lost new typing');
   // Typed but not yet saved when the file is reopened.
   await type(' CCC');await reopenSame();await delay(1200);
   assert.ok(await js(`document.querySelector('${body}').textContent.includes('CCC')`),'unsaved typing vanished on reopen');
   // Typing while the file is still being read.
   await js(`window.mockProvider.delay=1500`);await click('その他のメニュー');await click('スマホの設定');await click('保存先のファイルを開く');
   await delay(500);await type(' DDD');await delay(3500);await js(`window.mockProvider.delay=0`);
   assert.ok(await js(`document.querySelector('${body}').textContent.includes('DDD')`),'typing during the read vanished from the screen');
   assert.ok((await drafts()).some(d=>d.text.includes('DDD')),'typing during the read vanished from the draft');
   await click('マイシナリオへ戻る');await until(`!!document.querySelector('.mobile-library')`);
   await click('ファイルを開く');await until(`!!document.querySelector('${body}')`);await delay(900);
   await type(' EEE');await delay(2000);
   assert.ok((await drafts()).some(d=>d.text.includes('EEE')),'opening again from home lost typing');
  },
  async memo(){
   await fresh();await diverge();
   await click('TODOピンを置く（Ctrl+Shift+M）');await until(`!!document.querySelector('.mobile-memo-sheet input')`);await delay(300);
   await fill('.mobile-memo-sheet input','MEMOTEXT');
   await conflict();
   assert.ok(await copyHas('MEMOTEXT'),'a half-typed TODO memo was lost in the conflict copy');
  },
  async label(){
   await fresh();await diverge();
   await click('相関図');await until(`!!document.querySelector('.relation-label')`);await delay(500);
   await js(`document.querySelector('.relation-label').click()`);await until(`!!document.querySelector('.relation-editor input')`);
   await fill('.relation-editor input','LABELTEXT');
   await conflict();
   assert.ok(await copyHas('LABELTEXT'),'an open relation label was lost');
  },
  async npcName(){
   await fresh();await diverge();
   await click('相関図');await until(`!!document.querySelector('.relation-toolbar')`);await delay(500);
   await click('NPCを追加');await until(`!!document.querySelector('[aria-label="NPCの名前"]')`);
   await fill('[aria-label="NPCの名前"]','NEWNPC');
   await conflict();
   assert.ok(await copyHas('NEWNPC'),'the NPC name sheet was lost');
  },
  async form(){
   await fresh();await diverge();
   await click('執筆メモを開く');await js(`document.querySelector('[data-tab=npc]').click()`);await click('NPCを追加');
   await until(`!!document.querySelector('.item-form')`);await fill('.item-form [aria-label="名前"]','FORMNPC');
   await conflict();
   if(!await js(`!!document.querySelector('.panel-body')`)){await click('執筆メモを開く');await js(`document.querySelector('[data-tab=npc]').click()`);}
   assert.equal(await js(`document.querySelector('.item-form [aria-label="名前"]')?.value`),'FORMNPC','the unsaved NPC form did not follow the conflict copy');
  },
  async find(){
   await fresh();await click('挿入');await click('検索と置換');await until(`!!document.querySelector('.find-bar')`);
   assert.equal(await js(`window.trpgBack()`),true);await delay(700);
   assert.deepEqual(await js(`[!!document.querySelector('.find-bar'),!!document.querySelector('.mobile-library')]`),[false,false],'Back did not close the find bar first');
  },
  async toolbar(){
   await fresh();
   for(const width of [360,320]){
    win.setContentSize(width,640);await delay(700);
    const report=await js(`(()=>{const strip=document.querySelector('.mobile-toolbar-strip'),out={};for(const label of ['元に戻す','やり直す','挿入']){const e=[...document.querySelectorAll('.mobile-editor-toolbar button,.mobile-editor-toolbar summary')].find(b=>b.getAttribute('aria-label').startsWith(label));const r=e.getBoundingClientRect();out[label]=!strip.contains(e)&&r.left>=0&&r.right<=innerWidth+1&&r.width>=43.5||JSON.stringify([strip.contains(e),r.left,r.right,r.width,innerWidth]);}const pin=document.querySelector('.mobile-editor-toolbar [aria-label^="TODOピン"]').getBoundingClientRect();out.todo=pin.right<=strip.getBoundingClientRect().right+1&&pin.width>=43.5;out.overflow=strip.scrollWidth>strip.clientWidth+1;out.hint=strip.classList.contains('more');return out;})()`);
    assert.deepEqual(report,{'元に戻す':true,'やり直す':true,'挿入':true,todo:true,overflow:true,hint:true},`format bar at ${width}px`);
   }
   await js(`(()=>{const s=document.querySelector('.mobile-toolbar-strip');s.scrollLeft=s.scrollWidth;})()`);await delay(300);
   assert.equal(await js(`document.querySelector('.mobile-toolbar-strip').classList.contains('more')`),false,'the scroll hint stays at the end');
   win.setContentSize(360,740);await delay(500);
  },
  async popups(){
   await fresh();await click('執筆メモを開く');await js(`document.querySelector('[data-tab=notes]').click()`);await delay(300);
   await js(`document.querySelector('.mobile-drawer .template-menu').click()`);await until(`!!document.querySelector('.menu-list')`);
   await js(`window.trpgBack()`);await delay(500);
   assert.deepEqual(await js(`[!!document.querySelector('.menu-list'),!!document.querySelector('.mobile-drawer')]`),[false,true],'Back must close the ひな形 menu only');
   await click('パネルを閉じる');await click('相関図');await until(`!!document.querySelector('.relation-picker')`);
   await click('カードを追加');await until(`!!document.querySelector('.relation-picker-list')`);
   await js(`window.trpgBack()`);await delay(500);
   assert.deepEqual(await js(`[!!document.querySelector('.relation-picker-list'),!!document.querySelector('.relation-map')]`),[false,true],'Back must close the card picker only');
  },
  async chip(){
   await fresh();
   await type('前の行です');await js(`document.execCommand('insertParagraph')`);await js(`document.execCommand('insertText',false,'あいうえお')`);
   await click('TODOピンを置く（Ctrl+Shift+M）');await until(`!!document.querySelector('.mobile-memo-sheet input')`);await delay(300);await click('TODOのメモを閉じる');
   await js(`document.execCommand('insertText',false,'かきくけこ')`);await js(`document.execCommand('insertParagraph')`);await js(`document.execCommand('insertText',false,'次の行です')`);await delay(500);
   await js(`document.activeElement.blur()`);
   const hit=await js(`(()=>{const chip=document.querySelector('${body} .todo-pin'),r=chip.getBoundingClientRect(),p=chip.closest('p'),line=parseFloat(getComputedStyle(p).lineHeight),x=r.left+r.width/2,y=r.top+r.height/2,at=(a,b)=>document.elementFromPoint(a,b)?.closest('.todo-pin')===chip;return {center:at(x,y),taller:at(x,r.top-2)&&at(x,r.bottom+2),above:at(x,y-line*.75),below:at(x,y+line*.75),left:at(r.left-8,y),right:at(r.right+8,y),width:r.width>=36};})()`);
   assert.deepEqual(hit,{center:true,taller:true,above:false,below:false,left:false,right:false,width:true},'TODO chip hit area');
  },
  async wording(){
   await fresh();await click('マイシナリオへ戻る');await until(`!!document.querySelector('.mobile-library')`);
   await click('新しいシナリオ');await until(`!!document.querySelector('${body}')`);await delay(900);
   const view=await js(`(()=>{const b=document.querySelector('.mobile-status');return [b.getAttribute('aria-label'),b.querySelector('span:not(.mobile-sr)')?.textContent,b.className]})()`);
   assert.ok(view[0].includes('端末に保存済み'),`accessible name: ${view[0]}`);assert.equal(view[1],'端末のみ');assert.ok(!/unsaved|error/.test(view[2]),view[2]);
   await js(`IDBObjectStore.prototype.put=function(){throw new Error('quota')};0`);await type('失敗する');await delay(1500);
   assert.ok(await js(`document.querySelector('.mobile-status').classList.contains('error')`),'a failed draft save must be shown as an error');
   assert.ok((await status()).includes('失敗'),await status());
  }
 };
 let failed=0;
 for(const [name,block] of Object.entries(blocks)){
  if(only&&!only.includes(name))continue;
  try{await block();console.log(`PASS ${name}`);}catch(error){failed++;console.log(`FAIL ${name}: ${error.message.split("\n").slice(0,14).join(' | ')}`);}
 }
 console.log(failed?`${failed} failed`:'PASS: typing survives reopen, conflicts and Back');app.exit(failed?1:0);
});
