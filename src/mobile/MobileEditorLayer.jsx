// Touch counterparts of the desktop popovers: chips open sheets, "@" lists names above
// the format bar, and an information block offers to continue.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus } from 'lucide-react';
import { appendDialogue, focusSpeaker } from '../dialogue-commands.js';
import { appendInfoBlock } from '../InfoBlocks.js';
import { filterItems, findByTitle, kindLabel, normalizeLibrary, upsertItem } from '../library-model.mjs';
import { closePicker, pickerKey } from '../library/picker.js';
import { styleReference } from '../library/nodes.js';
import { speakerSuggestions } from '../library/manuscript.js';
import { uid } from '../model.mjs';
import { afterComposition } from './composition.js';
import Sheet from './Sheet.jsx';

const composing = event => event.nativeEvent.isComposing || event.keyCode === 229;
const blockNames = { blockquote: '共有情報', gmNote: 'GMメモ', dialogue: 'セリフ' };

// Writes a reference to the library; inside code, only the name.
function writeName(editor, from, to, name) {
  editor.chain().focus().command(({ tr, state }) => {
    const marks = state.doc.resolve(from).marks().filter(mark => mark.type.name !== 'link' && mark.type.name !== 'code');
    const content = state.doc.resolve(from).parent.type.spec.code
      ? state.schema.text(name, marks) : state.schema.nodes.libraryRef.create({ name }, null, marks);
    tr.replaceWith(from, to, content).setMeta(pickerKey, 'close');
    return true;
  }).run();
}

function MemoSheet({ editor, pos, fresh, onClose, host }) {
  const [memo, setMemo] = useState(() => editor.state.doc.nodeAt(pos)?.attrs.memo || '');
  const draft = useRef(memo), position = useRef(pos), done = useRef(false), input = useRef(null);
  function commit() {
    if (done.current || editor.isDestroyed || editor.view.composing) return;
    const node = editor.state.doc.nodeAt(position.current), next = draft.current.trim();
    if (node?.type.name === 'todoPin' && node.attrs.memo !== next) editor.view.dispatch(editor.state.tr.setNodeAttribute(position.current, 'memo', next));
  }
  function finish(save) {
    if (save) commit();
    done.current = true; onClose();
  }
  useEffect(() => {
    const follow = ({ transaction }) => {
      const result = transaction.mapping.mapResult(position.current);
      position.current = result.pos;
    };
    editor.on('transaction', follow);
    // Leaving the app must include what is being typed here.
    window.addEventListener('trpg-flush-drafts', commit);
    // A pin just placed asks for its memo. The editor takes focus a frame after inserting, so wait.
    const timer = fresh && setTimeout(() => input.current?.focus(), 60);
    return () => { clearTimeout(timer); editor.off('transaction', follow); window.removeEventListener('trpg-flush-drafts', commit); };
  }, []);
  function complete() {
    const node = editor.state.doc.nodeAt(position.current);
    done.current = true; onClose();
    if (node?.type.name === 'todoPin') editor.view.dispatch(editor.state.tr.delete(position.current, position.current + 1));
  }
  return <Sheet title="TODO" label="TODOのメモ" closeLabel="TODOのメモを閉じる" className="mobile-memo-sheet" host={host} onClose={() => finish(true)}>
    <form onSubmit={event => event.preventDefault()}>
      <input ref={input} className="mobile-field" aria-label="TODOのメモ" placeholder="何を書くか" enterKeyHint="done" value={memo}
        onChange={event => { draft.current = event.target.value; setMemo(event.target.value); }}
        onCompositionEnd={event => { draft.current = event.currentTarget.value; }}
        onKeyDown={event => { if (event.key === 'Enter' && !composing(event)) { event.preventDefault(); finish(true); } }}/>
      <div className="mobile-sheet-actions">
        <button type="button" onClick={complete}><Check size={18}/>完了</button>
        <span/>
        <button type="button" onClick={() => finish(false)}>キャンセル</button>
        <button type="button" className="mobile-primary" onClick={() => finish(true)}>保存</button>
      </div>
    </form>
  </Sheet>;
}

// Reachable without typing "@": search the library and tap to place a name.
function RecallSheet({ editor, library, onChange, onClose, host }) {
  const [query, setQuery] = useState('');
  const current = normalizeLibrary(library), title = query.trim();
  const items = filterItems(current.items.filter(item => item.title), { query });
  function place(name) {
    const { to } = editor.state.selection;
    onClose();
    writeName(editor, to, to, name);
  }
  function create(kind) {
    onChange(upsertItem(library, { id: uid(), kind, title, body: '', tags: [] }));
    place(title);
  }
  return <Sheet title="情報を呼び出す" host={host} onClose={onClose}>
    <input type="search" className="mobile-field" aria-label="呼び出す情報を検索" placeholder="名前・内容・タグで検索" value={query} onChange={event => setQuery(event.target.value)}/>
    <ul className="mobile-list">
      {items.map(item => <li key={item.id}><button type="button" onClick={() => place(item.title)}><span>{item.title}</span><small>{kindLabel(item.kind)}</small></button></li>)}
      {title && !findByTitle(library, title) && ['npc', 'info'].map(kind => <li key={kind}><button type="button" onClick={() => create(kind)}><span>「{title}」を新しく登録</span><small>{kindLabel(kind)}</small></button></li>)}
    </ul>
    {!current.items.length && !title && <p>まだ登録がありません。名前を入力すると登録できます。</p>}
  </Sheet>;
}

function ReferenceSheet({ name, library, onChange, onClose, onOpenItem, host }) {
  const item = findByTitle(library, name);
  return <Sheet title={name} label="参照の情報" closeLabel="参照の情報を閉じる" host={host} onClose={onClose}>
    {item ? <>
      <small className="mobile-muted">{[kindLabel(item.kind), ...item.tags].join('・')}</small>
      {item.body && <p className="mobile-reference-body">{item.body}</p>}
      <div className="mobile-sheet-actions"><span/><button type="button" className="mobile-primary" onClick={() => { onClose(); onOpenItem(item.id); }}>パネルで開く</button></div>
    </> : <>
      <p>まだ登録されていません。</p>
      <div className="mobile-sheet-actions"><span/><button type="button" className="mobile-primary" onClick={() => { onChange(upsertItem(library, { id: uid(), kind: 'info', title: name, body: '', tags: [] })); onClose(); }}>登録する</button></div>
    </>}
  </Sheet>;
}

// The strip docked on the format bar: names for "@", or "続けて追加" inside a block.
function Dock({ editor, library, onChange }) {
  const [state, setState] = useState({ picker: null, block: null });
  const box = useRef(null);
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      if (editor.isDestroyed) return;
      const focused = editor.view.hasFocus();
      const { from, query } = pickerKey.getState(editor.state);
      let block = null;
      const { $to } = editor.state.selection;
      for (let depth = $to.depth; depth > 0 && !block; depth--) if (blockNames[$to.node(depth).type.name]) block = $to.node(depth).type.name;
      const picker = focused && from !== null ? { from, query } : null;
      setState(previous => previous.block === (focused ? block : null) && previous.picker?.from === picker?.from && previous.picker?.query === picker?.query
        ? previous : { picker, block: focused ? block : null });
    };
    const update = () => { frame ||= requestAnimationFrame(read); };
    editor.on('transaction', update); editor.on('focus', update); editor.on('blur', update);
    return () => { cancelAnimationFrame(frame); editor.off('transaction', update); editor.off('focus', update); editor.off('blur', update); };
  }, [editor]);

  const { picker, block } = state;
  // The strip covers the foot of the page: keep the line being written above it.
  useLayoutEffect(() => {
    const scroller = editor.view.dom.closest('.editor-scroll');
    if (!scroller) return;
    const height = box.current?.offsetHeight || 0;
    scroller.style.setProperty('--mobile-dock-space', `${height}px`);
    if (!height) return;
    const caret = editor.view.coordsAtPos(editor.state.selection.head), top = box.current.getBoundingClientRect().top;
    if (caret.bottom > top - 4) scroller.scrollTop += caret.bottom - top + 8;
  }, [!!picker, block]);

  const query = picker?.query || '';
  const items = picker ? normalizeLibrary(library).items.filter(item => item.title && item.title.toLowerCase().includes(query.toLowerCase())).slice(0, 8) : [];
  const creations = picker && query && !findByTitle(library, query) ? ['npc', 'info'] : [];

  function choose(item, kind) {
    const { from } = pickerKey.getState(editor.state);
    if (from === null) return;
    const typed = editor.state.selection.from;
    afterComposition(editor, () => {
      const head = editor.state.selection.from;
      const to = /^[@＠][^\s@＠]*$/.test(editor.state.doc.textBetween(from, Math.max(from, head))) ? head : typed;
      if (!/^[@＠]/.test(editor.state.doc.textBetween(from, to))) return;
      // A new entry takes the name as it was finally written.
      const name = item ? item.title : editor.state.doc.textBetween(from + 1, to).trim();
      if (!name) return;
      if (!item && !findByTitle(library, name)) onChange(upsertItem(library, { id: uid(), kind, title: name, body: '', tags: [] }));
      writeName(editor, from, to, name);
    });
  }

  // Tapping the strip must neither move the caret nor end the composition.
  const hold = event => event.preventDefault();
  return <div className="mobile-dock">
    {picker ? <div ref={box} className="mobile-picker" role="listbox" aria-label="参照する情報" onMouseDown={hold}>
      {items.map(item => <button key={item.id} type="button" role="option" aria-selected="false" onClick={() => choose(item)}><span>{item.title}</span><small>{kindLabel(item.kind)}</small></button>)}
      {creations.map(kind => <button key={kind} type="button" role="option" aria-selected="false" onClick={() => choose(null, kind)}><span>「{query}」を新しく登録</span><small>{kindLabel(kind)}</small></button>)}
      {!items.length && !creations.length && <p>名前を続けて入力すると登録できます</p>}
      <button type="button" className="mobile-picker-close" onClick={() => closePicker(editor.view)}>閉じる</button>
    </div> : block ? <div ref={box} className="mobile-continue" onMouseDown={hold}>
      <button type="button" aria-label={block === 'dialogue' ? '次の人のセリフを続ける' : `別の${blockNames[block]}を続ける`} onClick={() => afterComposition(editor, () => {
        if (block === 'dialogue') { editor.view.focus(); appendDialogue(editor.state, editor.view.dispatch); focusSpeaker(editor); return; }
        appendInfoBlock(editor.state, editor.view.dispatch); editor.view.focus();
      })}><Plus size={18}/>{block === 'dialogue' ? '次の人のセリフ' : '続けて追加'}</button>
    </div> : null}
  </div>;
}

export default function MobileEditorLayer({ editor, doc, onChange, onOpenItem }) {
  const [sheet, setSheet] = useState(null);
  const latest = useRef();
  latest.current = { doc };
  const saveLibrary = library => onChange({ library });

  useEffect(() => {
    const kinds = new Map(normalizeLibrary(doc.library).items.map(item => [item.title, item.kind]));
    editor.storage.libraryRef.kinds = kinds;
    for (const element of editor.view.dom.querySelectorAll('.library-ref')) styleReference(element, element.dataset.name, kinds);
  }, [editor, doc.library]);

  useEffect(() => {
    const dom = editor.view.dom;
    const chipOf = event => event.target.closest?.('.todo-pin, .library-ref');
    // Reading a chip should not bring up the keyboard.
    const show = next => { editor.view.dom.blur(); setSheet(next); };
    const press = event => { if (chipOf(event)) { event.preventDefault(); event.stopPropagation(); } };
    const click = event => {
      const element = chipOf(event);
      if (!element) return;
      event.preventDefault();
      afterComposition(editor, () => {
        const pos = editor.view.posAtDOM(element, 0), node = editor.state.doc.nodeAt(pos);
        if (node?.type.name === 'todoPin') show({ type: 'memo', pos });
        else if (node?.type.name === 'libraryRef') show({ type: 'reference', name: node.attrs.name });
      });
    };
    dom.addEventListener('mousedown', press, true);
    dom.addEventListener('click', click, true);
    editor.storage.todoPin.edit = pos => show({ type: 'memo', pos, fresh: true });
    editor.storage.libraryRef.open = name => show({ type: 'reference', name });
    editor.storage.referencePicker.recall = () => show({ type: 'recall' });
    editor.storage.dialogue.touch = true;
    // Names offered in the speaker field of a line of dialogue.
    editor.storage.dialogue.suggestions = except => speakerSuggestions(editor.state.doc, except, latest.current.doc.library);
    return () => {
      dom.removeEventListener('mousedown', press, true);
      dom.removeEventListener('click', click, true);
      editor.storage.todoPin.edit = editor.storage.libraryRef.open = editor.storage.referencePicker.recall = editor.storage.dialogue.suggestions = null;
    };
  }, [editor]);

  if (editor.isDestroyed) return null;
  const host = editor.view.dom.closest('.mobile-app') || document.body;
  const close = () => setSheet(null);
  return <>
    <Dock editor={editor} library={doc.library} onChange={saveLibrary}/>
    {sheet?.type === 'memo' && <MemoSheet key={sheet.pos} editor={editor} pos={sheet.pos} fresh={sheet.fresh} onClose={close} host={host}/>}
    {sheet?.type === 'recall' && <RecallSheet editor={editor} library={doc.library} onChange={saveLibrary} onClose={close} host={host}/>}
    {sheet?.type === 'reference' && <ReferenceSheet name={sheet.name} library={doc.library} onChange={saveLibrary} onClose={close} onOpenItem={onOpenItem} host={host}/>}
  </>;
}
