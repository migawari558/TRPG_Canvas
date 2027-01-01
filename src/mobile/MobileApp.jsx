import ScenarioBrandMark from '../ScenarioBrandMark.jsx';
import { mobileTheme, mobileThemeVariables } from './mobile-themes.mjs';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ArrowLeft, FileText, List, FolderOpen, Plus, Save, Settings2, X, Search, Ellipsis, Info, PanelBottom, Workflow, Users } from 'lucide-react';
import ScenarioEditor, { serializeEditorMarkdown } from '../Editor.jsx';
import WritingCalendar from '../typing/WritingCalendar.jsx';
import SidePanel from '../library/SidePanel.jsx';
import RelationMap from '../relations/RelationMap.jsx';
import { collectManuscript } from '../library/manuscript.js';
import { flushDaily } from '../typing/dailyStore.js';
import Sheet from './Sheet.jsx';
import MobileSettings from './MobileSettings.jsx';
import { SaveButton, SaveSheet } from './SaveStatus.jsx';
import { closeTopLayer, useBack } from './back.js';
import SwipeDraft from './SwipeDraft.jsx';
import MobileOutline from './MobileOutline.jsx';
import { newDocument, outline } from '../model.mjs';
import { encodeContent } from '../inline-tokens.mjs';
import MobileFlow from './MobileFlow.jsx';
import { getTheme, readPreference, isDarkTheme } from '../themes.mjs';
import { ScenarioFiles, draftStore, parseScenario, scenarioFileName } from './files.mjs';
import { synchronizeDraft } from './sync.mjs';

// An unsaved NPC or 情報 form follows its scenario into a conflict copy.
function keepFormDrafts(from,to){
  for(const group of ['npc','info'])try{const value=localStorage.getItem(`trpg-library-draft-${from}-${group}`);if(value)localStorage.setItem(`trpg-library-draft-${to}-${group}`,value);}catch{}
}

export default function MobileApp() {
  const [entries, setEntries] = useState([]), [entry, setEntry] = useState(null), [tab, setTab] = useState('editor');
  const [drawer, setDrawer] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [saveDetailsOpen, setSaveDetailsOpen] = useState(false);
  const [menuOpen,setMenuOpen]=useState(false);
  const [panelTab,setPanelTab]=useState('notes'),[openItem,setOpenItem]=useState(null),[panelRevision,setPanelRevision]=useState(0);
  const [instance,setInstance]=useState(null),[todoCount,setTodoCount]=useState(0),[editing,setEditing]=useState(false);
  const [filePending,setFilePending]=useState(false);
  const [syncState,setSyncState]=useState('idle');
  const [draftFailed,setDraftFailed]=useState(false);
  // One per opening: everything bound to a document is rebuilt, even when the same file is opened again.
  const [session,setSession]=useState(0),sessionRef=useRef(0),composingIn=useRef(null);
  const syncRunning=useRef(null),syncTimer=useRef(null),lastEdit=useRef(0),syncRef=useRef(null);
  const [design, setDesign] = useState(() => { const value=readPreference('trpg-mobile-design',{}); return {theme:getTheme(value?.theme||'mono').id,fontSize:Math.max(10,Math.min(24,value?.defaultsVersion===2?(Number(value?.fontSize)||14):14))}; });
  const [deleteTarget,setDeleteTarget]=useState(null);
  const [draftQuery,setDraftQuery]=useState('');
  const filteredEntries=entries.filter(value=>[value.doc.title,value.doc.systemName,value.doc.subtitle].filter(Boolean).join(' ').toLocaleLowerCase().includes(draftQuery.trim().toLocaleLowerCase()));
  useEffect(()=>{try{localStorage.setItem('trpg-mobile-design',JSON.stringify({...design,defaultsVersion:2}));}catch{setMessage('表示設定を保存できませんでした');}},[design]);
  const [reading, setReading] = useState(false);
  const root=useRef(null),scrollFrame=useRef(null),scrollTarget=useRef(null),readingRef=useRef(false);
  readingRef.current=reading;
  const lastScroll = useRef(0);
  const scrollMotion=useRef({distance:0});
  function trackScroll(event) {
    if (!event.target.classList.contains('editor-scroll')) return;
    scrollTarget.current=event.target;
    if(scrollFrame.current!==null)return;
    scrollFrame.current=requestAnimationFrame(()=>{
      scrollFrame.current=null;
      if(!scrollTarget.current?.isConnected)return;
      const top=scrollTarget.current.scrollTop,delta=top-lastScroll.current,motion=scrollMotion.current;
      lastScroll.current=top;
      motion.distance=Math.sign(delta)===Math.sign(motion.distance)?motion.distance+delta:delta;
      const editingTitle = document.activeElement?.classList.contains('mobile-title');
      const next=editingTitle||top<16||motion.distance < -35?false:motion.distance>35&&top>70?true:readingRef.current;
      if(next!==readingRef.current){readingRef.current=next;setReading(next);motion.distance=0;}
    });
  }
  useEffect(()=>()=>{if(scrollFrame.current!==null)cancelAnimationFrame(scrollFrame.current);},[]);
  useLayoutEffect(()=>{
    if(!entry||tab!=='editor')return;
    const element=root.current;
    const header=element.querySelector(':scope > .mobile-header');
    function measure(){element.style.setProperty('--mobile-content-top',`${header?.offsetHeight||0}px`);}
    const observer=new ResizeObserver(measure);
    if(header)observer.observe(header);measure();
    return()=>observer.disconnect();
  },[entry?.key,tab]);
  const [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false), [headings, setHeadings] = useState([]);
  const current = useRef(null), editor = useRef(null), version = useRef(0), saved = useRef(0), timer = useRef(null), input = useRef(null), saving = useRef(Promise.resolve());
  const native = Capacitor.getPlatform() === 'android';
  useEffect(()=>{if(native)ScenarioFiles.setSystemBars({color:mobileTheme(design.theme).colors.paper,dark:isDarkTheme(design.theme)}).catch(()=>{});},[design.theme,native]);
  const [viewportHeight, setViewportHeight] = useState(() => window.visualViewport?.height || window.innerHeight);
  useEffect(() => {
    const resize = () => setViewportHeight(window.visualViewport?.height || window.innerHeight);
    window.visualViewport?.addEventListener('resize', resize);
    window.addEventListener('resize', resize);
    return () => { window.visualViewport?.removeEventListener('resize', resize); window.removeEventListener('resize', resize); };
  }, []);
  // Android resizes the window for its keyboard: a focused field and a much lower view mean it is up.
  const full = useRef({ width: 0, height: 0 });
  // A clearly different width is a rotation or a new window: measure again.
  if (Math.abs(window.innerWidth - full.current.width) > 40) full.current = { width: window.innerWidth, height: viewportHeight };
  else if (viewportHeight > full.current.height) full.current = { ...full.current, height: viewportHeight };
  const keyboard = editing && full.current.height - viewportHeight > 120;
  useEffect(() => {
    const check = () => setEditing(!!document.activeElement?.matches('textarea,[contenteditable="true"],input:not([type=checkbox]):not([type=range]):not([type=file])'));
    const later = () => setTimeout(check, 0);
    document.addEventListener('focusin', check); document.addEventListener('focusout', later);
    return () => { document.removeEventListener('focusin', check); document.removeEventListener('focusout', later); };
  }, []);
  // The keyboard must not cover the field being edited.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const field = document.activeElement;
      if (!field?.closest('.mobile-app')) return;
      if (editor.current && field === editor.current.view.dom) editor.current.commands.scrollIntoView();
      else if (field.matches('input,textarea,[contenteditable="true"]')) field.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [viewportHeight]);
  const countTodos = value => setTodoCount(value && !value.isDestroyed ? collectManuscript(value.state.doc).todos.length : 0);
  const refresh = async () => setEntries((await draftStore('list')).sort((a,b) => b.doc.updatedAt.localeCompare(a.doc.updatedAt)));
  useEffect(() => { refresh().catch(error => setMessage(error.message)); }, []);
  function snapshot() {
    const value = current.current;
    if (!value) return null;
    return { ...value, doc: { ...value.doc, ...(editor.current && !editor.current.isDestroyed ? { content: encodeContent(editor.current.getJSON()), markdown: serializeEditorMarkdown(editor.current) } : {}) } };
  }
  async function localSave() {
    clearTimeout(timer.current);
    const revision = version.current;
    let value;
    try {
      // With the text on screen but out of reach, nothing must look saved.
      if (current.current && root.current?.querySelector('.mobile-body .ProseMirror') && (!editor.current || editor.current.isDestroyed)) throw new Error('本文を読み取れません。シナリオを開き直してください');
      value = snapshot();
      if (!value) return;
      saving.current = saving.current.catch(() => {}).then(() => draftStore('put', value));
      await saving.current;
    } catch (error) { setDraftFailed(true); throw error; }
    setDraftFailed(false);
    countTodos(editor.current);
    if (current.current?.key === value.key) { saved.current = revision; setDirty(version.current !== revision); }
    return value;
  }
  function changed(patch) {
    if (!current.current) return;
    lastEdit.current=Date.now();
    const next = { ...current.current, doc: { ...current.current.doc, ...patch, updatedAt: new Date().toISOString() } };
    current.current = next; version.current++; setDirty(true);setFilePending(true);
    if (patch) setEntry(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => localSave().catch(error => setMessage(`端末への保存に失敗: ${error.message}`)), 650);
    clearTimeout(syncTimer.current);
    syncTimer.current=setTimeout(()=>syncRef.current?.(),650);
  }
  function synchronize(force=false,onlyKey=null) {
    if(!native)return Promise.resolve();
    if(syncRunning.current)return syncRunning.current;
    const active=current.current;
    if(!active?.uri || (onlyKey&&active.key!==onlyKey))return Promise.resolve();
    async function work(){
      if(!force&&(Date.now()-lastEdit.current<600||editor.current?.view.composing))return;
      setSyncState('syncing');
      try{
        const opened=sessionRef.current,startVersion=version.current,value=await localSave();
        if(!value)return;
        const result=await synchronizeDraft(value,{read:options=>ScenarioFiles.readFile(options),write:options=>ScenarioFiles.write(options),parse:parseScenario,canApply:()=>sessionRef.current===opened&&current.current?.key===value.key&&version.current===startVersion&&!isComposing()});
        if(result.action==='postponed')return;
        if(sessionRef.current!==opened||current.current?.key!==value.key)return;
        // Everything on screen is about to be replaced: take what is still being typed.
        if(result.copy){flushFields();keepFormDrafts(value.doc.id,result.entry.doc.id);}
        let next=result.entry;
        if(version.current!==startVersion){const latest=snapshot().doc;next={...next,doc:result.action==='conflict'?{...latest,id:next.doc.id,title:next.doc.title}:latest};}
        // Persist the backup first, then update the cached external original.
        if(result.copy)await draftStore('put',next);
        if(result.original)await draftStore('put',result.original);
        if(result.copy)flushFields();
        if(version.current!==startVersion){const latest=snapshot().doc;next={...next,doc:result.action==='conflict'?{...latest,id:next.doc.id,title:next.doc.title}:latest};}
        current.current=next;setEntry(next);setFilePending(!next.uri||JSON.stringify(next.doc)!==next.baseText);
        saving.current=saving.current.catch(()=>{}).then(()=>draftStore('put',next));await saving.current;
        if(result.copy)setMessage('元ファイルの変更を検知したため、スマホの編集を「競合コピー」として端末へ保存しました。このコピーで編集を続けられます。元ファイルは上書きしていません。');
        setSyncState('idle');await refresh();
      }catch(error){setSyncState('error');setMessage(`自動保存できませんでした。下書きを保持して再試行します: ${error.message}`);}
    }
    const task=work();syncRunning.current=task;
    task.finally(()=>{
      syncRunning.current=null;
      const value=snapshot();
      if(value?.uri&&JSON.stringify(value.doc)!==value.baseText){clearTimeout(syncTimer.current);syncTimer.current=setTimeout(()=>syncRef.current?.(),5000);}
    });return task;
  }
  syncRef.current=synchronize;
  useEffect(()=>()=>clearTimeout(syncTimer.current),[]);
  const isComposing=()=>!!composingIn.current?.isConnected&&!!document.activeElement?.contains(composingIn.current);
  // Also keeps what is still being typed in a sheet or on the map.
  function flushFields(){if(current.current)window.dispatchEvent(new Event('trpg-flush-drafts'));flushDaily();}
  async function flushCurrent(){flushFields();await syncRunning.current;await localSave();if(native&&current.current?.uri)await synchronize(true,current.current.key);}
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') flushCurrent().catch(() => {}); else syncRef.current?.(); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); clearTimeout(timer.current); };
  }, []);
  async function run(action) { setBusy(true); setMessage(''); try { await action(); } catch(error) { setMessage(error.message); } finally { setBusy(false); } }
  async function open(value,fresh=false) {
    await flushCurrent();
    let seen=version.current;
    if(!fresh)value=(await draftStore('get',value.key))||value;
    if(native&&value.uri){
      try{
        const result=await synchronizeDraft(value,{read:options=>ScenarioFiles.readFile(options),write:options=>ScenarioFiles.write(options),parse:parseScenario,mode:'open'});
        if(result.copy){await draftStore('put',result.copy);keepFormDrafts(value.doc.id,result.copy.doc.id);}
        if(result.original)await draftStore('put',result.original);
        value=result.entry;
        if(result.copy)setMessage('元ファイルの変更を検知したため、未反映の下書きを競合コピーとして保護しました。');
      }catch(error){setMessage(`元ファイルを読み込めないため端末の下書きを開きます: ${error.message}`);}
    }
    await draftStore('put',value);
    // Typing goes on while the file is read: keep it, and let it win over what was just read.
    for(;;){
      await syncRunning.current;
      flushFields();
      if(!current.current||version.current===seen)break;
      seen=version.current;
      const kept=await localSave();
      if(kept?.key===value.key)return;
    }
    clearTimeout(timer.current);
    current.current=value;version.current=saved.current=0;editor.current=null;setSession(++sessionRef.current);setDraftFailed(false);
    setEntry(value);setDirty(false);setSyncState('idle');setTab('editor');setDrawer(null);setPanelTab('notes');setOpenItem(null);setTodoCount(0);setSettingsOpen(false);setReading(false);lastScroll.current=0;setHeadings(outline(value.doc.content));
    setFilePending(!value.uri||value.baseText!==JSON.stringify(value.doc));
  }
  async function pick() {
    await localSave();
    if (!native) { input.current.click(); return; }
    const file = await ScenarioFiles.open();
    if (file.cancelled) return;
    const doc = parseScenario(file.text), key = file.uri;
    const existing = (await draftStore('list')).find(item => item.key === key);
    if(existing){await open(existing);return;}
    const value = { key, doc, uri: file.uri, hash: file.hash, name:file.name, provider:file.provider, baseText: JSON.stringify(doc) };
    await open(value,true);
  }
  async function saveFile() {
    flushFields();
    await syncRunning.current;
    const value = await localSave();
    const writingVersion=version.current;
    if (!value) return;
    if(native&&value.uri){await synchronize(true,value.key);return;}
    if (!native) { const url = URL.createObjectURL(new Blob([JSON.stringify(value.doc, null, 2)], { type:'application/json' })); const link=document.createElement('a'); link.href=url; link.download=scenarioFileName(value.doc); link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); setMessage('確認用ファイルを書き出しました'); return; }
    const result = value.uri ? await ScenarioFiles.write({ uri:value.uri, hash:value.hash, text:JSON.stringify(value.doc,null,2) }) : await ScenarioFiles.create({ name:scenarioFileName(value.doc), text:JSON.stringify(value.doc,null,2) });
    if (result.cancelled) return;
    const next = { ...current.current, uri:result.uri, hash:result.hash, name:result.name, provider:result.provider, baseText:JSON.stringify(value.doc), fileSavedAt:new Date().toISOString() };
    current.current=next; setEntry(next);setFilePending(version.current!==writingVersion); await localSave(); setMessage('ファイルへの書き込みと再読込の一致を確認しました。Driveのクラウドへの反映完了は未確認です。PC側では同期後にシナリオを開き直してください。');
  }
  function navigate(item) {
    setTab('editor'); setDrawer(null); setReading(false);
    requestAnimationFrame(() => { const instance=editor.current; if(!instance || instance.isDestroyed)return; const target=outline(instance.getJSON()).find(h=>h.id===item.id); if(!target)return; instance.commands.setTextSelection(target.pos+1); instance.view.dom.children[target.index]?.scrollIntoView({block:'start'}); });
  }
  const doc=entry?.doc;
  async function goHome() { await flushCurrent(); current.current = null; editor.current = null; setEntry(null); setDrawer(null); await refresh(); }
  function showEditor() { setDrawer(null); setTab('editor'); setReading(false); }
  function showMode(id) { if (id !== 'editor') editor.current?.view.dom.blur(); setTab(id); setDrawer(null); setReading(false); }
  function openPanel() { editor.current?.view.dom.blur(); setPanelRevision(value => value + 1); setDrawer('panel'); }
  function openPanelItem(id) { setOpenItem({ id }); openPanel(); }
  function openOutline() { if (editor.current) setHeadings(outline(editor.current.getJSON())); editor.current?.view.dom.blur(); setDrawer('outline'); }
  useBack(!!drawer, () => setDrawer(null));
  // Android's Back button (see MainActivity) and Esc: sheets first, then 本文, then home.
  const back = useRef();
  back.current = () => {
    if (closeTopLayer()) return true;
    if (!current.current) return false;
    if (tab !== 'editor') showMode('editor'); else run(goHome);
    return true;
  };
  useEffect(() => {
    window.trpgBack = () => back.current();
    const escape = event => { if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing && closeTopLayer()) event.preventDefault(); };
    window.addEventListener('keydown', escape);
    return () => { delete window.trpgBack; window.removeEventListener('keydown', escape); };
  }, []);
  return <div ref={root} className={`mobile-app ${!entry?'mobile-home':''} ${entry&&tab==='editor'?'mobile-editor-open':''} ${keyboard?'mobile-typing':''} ${reading && entry && tab==='editor' ? 'mobile-reading' : ''}`} data-theme={design.theme} style={{...mobileThemeVariables(design.theme),height:viewportHeight,'--editor-font-size':`${design.fontSize}px`,colorScheme:isDarkTheme(design.theme)?'dark':'light'}} onScrollCapture={trackScroll} onCompositionStartCapture={event=>{composingIn.current=event.target;}} onCompositionEndCapture={()=>{composingIn.current=null;}} onMouseDown={event=>{if(event.target.closest('.editor-toolbar button, .editor-toolbar summary, .mobile-format-shade'))event.preventDefault();}}>
    <header className="mobile-header">
      {entry ? <>
        <button aria-label="マイシナリオへ戻る" disabled={busy} onClick={() => run(goHome)}><ArrowLeft size={20}/></button>
        <input className="mobile-title" aria-label="シナリオタイトル" value={doc.title} placeholder="無題のシナリオ" onChange={event => changed({ title: event.target.value })}/>
        <SaveButton entry={entry} syncState={syncState} filePending={filePending} dirty={dirty} failed={draftFailed} onClick={() => setSaveDetailsOpen(true)}/>
        <button aria-label="その他のメニュー" title="メニュー" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Ellipsis size={20}/></button>
      </> : <><ScenarioBrandMark className="mobile-brand-mark"/><strong>マイシナリオ</strong><button className="mobile-settings-open" aria-label="スマホの設定" title="設定" onClick={() => setSettingsOpen(true)}><Settings2 size={20}/></button></>}
    </header>
    {deleteTarget && <Sheet title="下書きを削除しますか？" label="端末の下書きを削除" closeLabel="削除の確認を閉じる" className="mobile-delete-dialog" onClose={()=>setDeleteTarget(null)}><p>「{deleteTarget.doc.title}」の端末内の下書きを削除します。Driveなどの元ファイルは削除しません。未反映の変更は失われます。</p><div className="mobile-sheet-actions"><span/><button disabled={busy} onClick={()=>setDeleteTarget(null)}>キャンセル</button><button className="mobile-danger" disabled={busy} onClick={()=>run(async()=>{await syncRunning.current;await draftStore('delete',deleteTarget.key);setDeleteTarget(null);await refresh();setMessage('下書きを削除しました');})}>下書きを削除</button></div></Sheet>}
    {message && <div className="mobile-message" role="status">{message}<button aria-label="通知を閉じる" onClick={()=>setMessage('')}><X size={16}/></button></div>}
    {!entry ? <main className="mobile-library">
      <div className="mobile-home-actions"><button className="mobile-primary" disabled={busy} onClick={()=>run(async()=>{const doc=newDocument(); const value={key:crypto.randomUUID(),doc};await draftStore('put',value);await open(value);})}><Plus size={18}/>新しいシナリオ</button><button className="mobile-secondary" disabled={busy} onClick={()=>run(pick)}><FolderOpen size={18}/>ファイルを開く</button></div>
      <WritingCalendar weeks={26}/>
      <div className="mobile-library-heading"><h2>端末の下書き</h2><span>{entries.length}</span></div>
      {!!entries.length&&<div className="mobile-draft-search"><Search size={18}/><input type="search" aria-label="下書きを検索" placeholder="シナリオを検索" value={draftQuery} onChange={event=>setDraftQuery(event.target.value)}/>{draftQuery&&<button aria-label="下書き検索をクリア" onClick={()=>setDraftQuery('')}><X size={18}/></button>}</div>}
      <div className="mobile-drafts">{filteredEntries.map(value=><SwipeDraft key={value.key} value={value} onOpen={()=>run(()=>open(value))} onDelete={()=>setDeleteTarget(value)}/>)}</div>
      {!entries.length&&<div className="mobile-library-empty"><FileText size={32}/><p>まだ下書きはありません</p><small>ファイルを開くか、新しいシナリオを作成してください。</small></div>}
      {!!entries.length&&!filteredEntries.length&&<p role="status">一致する下書きがありません。</p>}
    </main> : <>
      {saveDetailsOpen && <SaveSheet entry={entry} syncState={syncState} filePending={filePending} dirty={dirty} failed={draftFailed} busy={busy} onClose={()=>setSaveDetailsOpen(false)} onSave={() => run(async () => { await saveFile(); setSaveDetailsOpen(false); })}/>}
      {menuOpen && <Sheet title="メニュー" className="mobile-menu" onClose={()=>setMenuOpen(false)}>
        <button type="button" aria-label="シナリオ情報を編集" onClick={()=>{setMenuOpen(false);setInfoOpen(true);}}><Info size={20}/>シナリオ情報</button>
        <button type="button" aria-label="元ファイルに保存" disabled={busy} onClick={()=>{setMenuOpen(false);run(saveFile);}}><Save size={20}/>元ファイルに保存</button>
        <button type="button" aria-label="スマホの設定" onClick={()=>{setMenuOpen(false);setSettingsOpen(true);}}><Settings2 size={20}/>設定</button>
      </Sheet>}
      <section className={`mobile-body ${tab==='editor'?'':'hidden'}`}><ScenarioEditor compactToolbar key={`${entry.key}:${session}`} doc={doc} onChange={changed} onEdit={()=>changed()} onOpenItem={openPanelItem} onReady={value=>{editor.current=value;setInstance(value);countTodos(value);if(value)setHeadings(outline(value.getJSON()));}}/></section>
      {tab === 'flow' && <MobileFlow key={`${entry.key}:${session}`} doc={doc} theme={design.theme}/>}
      {tab === 'relations' && <section className="mobile-relations" aria-label="相関図の画面"><RelationMap key={`${entry.key}:${session}`} touch library={doc.library} onChange={library=>changed({library})} onOpenItem={openPanelItem}/></section>}
      {infoOpen && <Sheet title="シナリオ情報" className="notes mobile-settings" onClose={()=>setInfoOpen(false)}>{[['title','シナリオ名'],['systemName','システム名'],['subtitle','シナリオの説明']].map(([key,label])=><label className="mobile-setting" key={key}>{label}<input type="text" aria-label={label} value={doc[key]||''} maxLength={key==='systemName'?80:200} onChange={event=>changed({[key]:event.target.value})}/></label>)}<p>変更は端末に自動保存します。Driveに連携済みなら元ファイルへ自動保存します。</p></Sheet>}
      {drawer && <div className={`mobile-drawer-shade ${drawer==='panel'?'notes-shade':''}`} onClick={()=>setDrawer(null)}><aside className={`mobile-drawer ${drawer==='panel'?'notes':drawer}`} role="dialog" aria-modal="true" aria-label={drawer==='outline'?'目次':'執筆パネル'} onClick={event=>event.stopPropagation()}>{drawer==='outline'
        ? <MobileOutline headings={headings} onNavigate={navigate} headerAction={<button className="mobile-drawer-close" aria-label="パネルを閉じる" onClick={()=>setDrawer(null)}><X size={20}/></button>}/>
        : <SidePanel tab={panelTab} onTab={setPanelTab} value={doc.writingNotes||''} doc={doc} documentKey={`${entry.key}:${session}`} editor={instance} editorContent={panelRevision} openItem={openItem} onItemShown={()=>setOpenItem(null)} onOpenItem={id=>setOpenItem({id})} onChange={changed} onShowEditor={showEditor} todoProps={{keepOpen:true,emptyHint:'下の「TODO」ボタンで、あとで書く場所に目印を置けます。'}} width={320} onWidth={()=>{}} headerAction={<button className="mobile-drawer-close" aria-label="パネルを閉じる" onClick={()=>setDrawer(null)}><X size={20}/></button>}/>}</aside></div>}
      <nav className="mobile-nav" aria-label="スマホ編集モード">
        <button type="button" aria-label="目次を開く" aria-expanded={drawer==='outline'} onClick={openOutline}><i><List size={20}/></i><span>目次</span></button>
        {[['editor','本文',FileText],['flow','プロット',Workflow],['relations','相関図',Users]].map(([id,label,Icon])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>showMode(id)}><i><Icon size={20}/></i><span>{label}</span></button>)}
        <button type="button" aria-label="執筆メモを開く" title={todoCount?`パネル（TODO ${todoCount}件）`:'パネル（NPC・情報・メモ・TODO）'} aria-expanded={drawer==='panel'} onClick={openPanel}><i><PanelBottom size={20}/>{todoCount>0&&<b className="mobile-nav-count">{todoCount>99?'99+':todoCount}</b>}</i><span>パネル</span></button>
      </nav>
    </>}
    {settingsOpen && <MobileSettings design={design} onDesign={setDesign} native={native} busy={busy} run={run} onClose={()=>setSettingsOpen(false)} onPick={()=>run(async()=>{setSettingsOpen(false);await pick();})}/>}
    <input hidden type="file" accept=".json,.trpg.json" ref={input} onChange={event=>{const file=event.target.files[0];event.target.value='';if(file)run(async()=>{const doc=parseScenario(await file.text());const value={key:crypto.randomUUID(),doc};await draftStore('put',value);await open(value);});}}/>
  </div>;
}
