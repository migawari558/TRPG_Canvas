import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NodeSelection } from '@tiptap/pm/state';
import { findByTitle, kindLabel, normalizeLibrary, upsertItem } from '../library-model.mjs';
import { uid } from '../model.mjs';
import { closePicker, pickerKey } from './picker.js';
import { styleReference } from './nodes.js';
import { speakerNames } from './manuscript.js';

const composing = event => event.nativeEvent.isComposing || event.keyCode === 229;

// Keeps a floating box next to an anchor and inside the window.
function Floating({ anchor, className, children, ...props }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const box = ref.current, { offsetWidth: width, offsetHeight: height } = box;
    const below = anchor.bottom + 6 + height <= innerHeight - 8;
    box.style.left = `${Math.max(8, Math.min(anchor.left, innerWidth - width - 8))}px`;
    box.style.top = `${Math.max(8, below ? anchor.bottom + 6 : anchor.top - height - 6)}px`;
  });
  return <div ref={ref} className={`library-popover ${className}`} {...props}>{children}</div>;
}

function TodoEditor({ editor, pos, onClose }) {
  const node = editor.state.doc.nodeAt(pos);
  const [memo, setMemo] = useState(node?.attrs.memo || '');
  const draft = useRef(memo), position = useRef(pos), done = useRef(false), imeActive = useRef(false);
  function commit() {
    if (done.current || imeActive.current || editor.isDestroyed) return;
    const current = editor.state.doc.nodeAt(position.current), next = draft.current.trim();
    if (current?.type.name === 'todoPin' && current.attrs.memo !== next) editor.view.dispatch(editor.state.tr.setNodeAttribute(position.current, 'memo', next));
  }
  function finish(save, refocus) {
    if (save) commit();
    done.current = true; onClose();
    if (refocus && !editor.isDestroyed) editor.chain().focus(null, { scrollIntoView: false }).setTextSelection(Math.min(position.current + 1, editor.state.doc.content.size)).run();
  }
  useEffect(() => {
    const follow = ({ transaction }) => { position.current = transaction.mapping.map(position.current); };
    editor.on('transaction', follow);
    // Saving and closing must include what is being typed here.
    window.addEventListener('trpg-flush-drafts', commit);
    return () => { editor.off('transaction', follow); window.removeEventListener('trpg-flush-drafts', commit); commit(); };
  }, []);
  return <form className="todo-editor" onSubmit={event => event.preventDefault()} onBlur={event => {
    // Switching to another window blurs the field too, but it keeps focus: stay open.
    if (!done.current && !event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.contains(document.activeElement)) finish(true, false);
  }}>
    <input autoFocus aria-label="TODOのメモ" placeholder="何を書くか" value={memo}
      onChange={event => { draft.current = event.target.value; setMemo(event.target.value); }}
      onCompositionStart={() => { imeActive.current = true; }} onCompositionEnd={event => { imeActive.current = false; draft.current = event.currentTarget.value; }}
      onKeyDown={event => {
        if (composing(event)) return;
        if (event.key === 'Enter') { event.preventDefault(); finish(true, true); }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); finish(false, true); }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') commit();
      }}/>
    <small>Enterで保存・Escで取り消し</small>
  </form>;
}

function PickerList({ editor, library, onChange }) {
  const [picker, setPicker] = useState(null), [index, setIndex] = useState(0);
  useEffect(() => {
    const update = () => {
      const { from, query } = pickerKey.getState(editor.state);
      setPicker(current => from === null ? null : current?.from === from && current.query === query ? current : { from, query });
    };
    const blur = () => { if (document.activeElement !== editor.view.dom && pickerKey.getState(editor.state).from !== null) closePicker(editor.view); };
    editor.on('transaction', update); editor.on('blur', blur);
    return () => { editor.off('transaction', update); editor.off('blur', blur); };
  }, [editor]);
  useEffect(() => setIndex(0), [picker?.from, picker?.query]);

  const query = picker?.query || '', needle = query.toLowerCase();
  const items = picker ? normalizeLibrary(library).items.filter(item => item.title && item.title.toLowerCase().includes(needle)).slice(0, 8) : [];
  // A new name can be registered as a character or as information.
  const creations = picker && query && !findByTitle(library, query) ? ['npc', 'info'] : [];
  const count = items.length + creations.length, active = Math.min(index, Math.max(0, count - 1));

  function choose(choice) {
    if (!picker || editor.view.composing) return;
    const item = items[choice], name = item ? item.title : query, kind = item ? item.kind : creations[choice - items.length];
    if (!name || !kind) return;
    if (!item) onChange(upsertItem(library, { id: uid(), kind, title: name, body: '', tags: [] }));
    const { from } = picker;
    editor.chain().focus().command(({ tr, state }) => {
      const marks = state.doc.resolve(from).marks().filter(mark => mark.type.name !== 'link');
      // Characters are written as ordinary text, everything else as a reference.
      const content = kind === 'npc' ? state.schema.text(name, marks) : state.schema.nodes.libraryRef.create({ name }, null, marks);
      tr.replaceWith(from, state.selection.from, content).setMeta(pickerKey, 'close');
      return true;
    }).run();
  }
  editor.storage.referencePicker.onKey = event => {
    if (event.key === 'Escape') { closePicker(editor.view); event.stopPropagation(); return true; }
    if (!count) return false;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { setIndex((active + (event.key === 'ArrowDown' ? 1 : count - 1)) % count); return true; }
    if ((event.key === 'Enter' || event.key === 'Tab') && !event.shiftKey && !event.ctrlKey && !event.metaKey) { choose(active); return true; }
    return false;
  };
  if (!picker || editor.isDestroyed) return null;
  const coords = editor.view.coordsAtPos(picker.from);
  const option = (key, choice, content) => <button key={key} type="button" role="option" aria-selected={choice === active} className={choice === active ? 'active' : ''} onMouseEnter={() => setIndex(choice)} onMouseDown={event => event.preventDefault()} onClick={() => choose(choice)}>{content}</button>;
  return <Floating anchor={coords} className="library-picker" role="listbox" aria-label="参照する情報">
    {items.map((item, choice) => option(item.id, choice, <><span>{item.title}</span><small>{kindLabel(item.kind)}</small></>))}
    {creations.map((kind, offset) => option(`new-${kind}`, items.length + offset, <><span>「{query}」を新しく登録</span><small>{kindLabel(kind)}</small></>))}
    {!count && <p>名前を続けて入力すると登録できます</p>}
  </Floating>;
}

// Popovers for the chips in the manuscript and the "@" list. Desktop only.
export default function InlineLayer({ editor, doc, onChange, onOpenItem }) {
  const [pop, setPop] = useState(null);
  const popRef = useRef(null), hideTimer = useRef(null), hideRef = useRef(null), latest = useRef({});
  latest.current = { doc, onOpenItem };
  popRef.current = pop;
  const library = normalizeLibrary(doc.library);
  const saveLibrary = next => onChange({ library: next });

  useEffect(() => {
    const kinds = new Map(library.items.map(item => [item.title, item.kind]));
    editor.storage.libraryRef.kinds = kinds;
    for (const element of editor.view.dom.querySelectorAll('.library-ref')) styleReference(element, element.dataset.name, kinds);
  }, [editor, doc.library]);

  useEffect(() => {
    const dom = editor.view.dom;
    const chipOf = event => event.target.closest?.('.todo-pin, .library-ref:not(.npc)');
    const show = (element, pos = editor.view.posAtDOM(element, 0)) => {
      clearTimeout(hideTimer.current);
      if (popRef.current?.edit) return;
      const node = editor.state.doc.nodeAt(pos);
      if (node?.type.name === 'todoPin' || node?.type.name === 'libraryRef') setPop({ pos, element, edit: false });
    };
    const hide = () => { clearTimeout(hideTimer.current); hideTimer.current = setTimeout(() => setPop(current => current?.edit ? current : null), 180); };
    const edit = pos => {
      clearTimeout(hideTimer.current);
      const element = editor.view.nodeDOM(pos);
      if (element?.getBoundingClientRect) setPop({ pos, element, edit: true });
    };
    const openName = name => {
      const item = findByTitle(latest.current.doc.library, name);
      if (item) { setPop(null); latest.current.onOpenItem?.(item.id); }
    };
    const activate = element => {
      const pos = editor.view.posAtDOM(element, 0), node = editor.state.doc.nodeAt(pos);
      if (node?.type.name === 'todoPin') edit(pos);
      else if (node && findByTitle(latest.current.doc.library, node.attrs.name)) openName(node.attrs.name);
      else show(element, pos);
    };
    const over = event => { const element = chipOf(event); if (element) show(element); };
    const out = event => { if (chipOf(event)) hide(); };
    const click = event => { const element = chipOf(event); if (element && event.button === 0) activate(element); };
    const keydown = event => {
      const element = chipOf(event);
      if (!element || event.isComposing) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); activate(element); }
      if (event.key === 'Escape') setPop(null);
    };
    // Arrow keys can select a chip; show the same information then.
    const selection = () => {
      const { selection: current } = editor.state;
      if (!editor.view.hasFocus() || !(current instanceof NodeSelection)) return;
      const element = editor.view.nodeDOM(current.from);
      if (element?.matches?.('.todo-pin, .library-ref:not(.npc)')) show(element, current.from);
    };
    const typing = ({ transaction }) => { if (transaction.docChanged && !popRef.current?.edit) setPop(null); };
    const scrolled = () => { if (!popRef.current?.edit) setPop(null); };
    // Names offered in the speaker field of a line of dialogue.
    editor.storage.dialogue.suggestions = except => [...new Set([
      ...normalizeLibrary(latest.current.doc.library).items.filter(item => item.kind === 'npc' && item.title).map(item => item.title),
      ...speakerNames(editor.state.doc, except)
    ])];
    editor.storage.todoPin.edit = edit;
    editor.storage.libraryRef.open = openName;
    dom.addEventListener('mouseover', over); dom.addEventListener('mouseout', out); dom.addEventListener('focusin', over); dom.addEventListener('focusout', out); dom.addEventListener('click', click); dom.addEventListener('keydown', keydown, true);
    editor.on('selectionUpdate', selection); editor.on('transaction', typing);
    window.addEventListener('scroll', scrolled, true);
    hideRef.current = hide;
    return () => {
      clearTimeout(hideTimer.current);
      editor.storage.todoPin.edit = editor.storage.libraryRef.open = editor.storage.dialogue.suggestions = null;
      dom.removeEventListener('mouseover', over); dom.removeEventListener('mouseout', out); dom.removeEventListener('focusin', over); dom.removeEventListener('focusout', out); dom.removeEventListener('click', click); dom.removeEventListener('keydown', keydown, true);
      editor.off('selectionUpdate', selection); editor.off('transaction', typing);
      window.removeEventListener('scroll', scrolled, true);
    };
  }, [editor]);

  if (editor.isDestroyed) return null;
  const host = editor.view.dom.closest('.app') || document.body;
  let content = null;
  if (pop?.element.isConnected && pop.element.getClientRects().length) {
    const node = editor.state.doc.nodeAt(pop.pos);
    const anchor = pop.element.getBoundingClientRect();
    const hover = { onMouseEnter: () => clearTimeout(hideTimer.current), onMouseLeave: () => hideRef.current() };
    if (pop.edit) content = <Floating anchor={anchor} className="todo-popover" role="dialog" aria-label="TODOの編集"><TodoEditor key={pop.pos} editor={editor} pos={pop.pos} onClose={() => setPop(null)}/></Floating>;
    else if (node?.type.name === 'todoPin') content = <Floating anchor={anchor} className="todo-popover" role="tooltip" {...hover}><p>{node.attrs.memo || 'メモはまだありません'}</p><small>クリックで編集</small></Floating>;
    else if (node?.type.name === 'libraryRef') {
      const { name } = node.attrs, item = findByTitle(doc.library, name);
      content = <Floating anchor={anchor} className="ref-popover" role="tooltip" {...hover}>{item
        ? <><strong>{item.title}</strong><small>{[kindLabel(item.kind), ...item.tags].join('・')}</small>{item.body && <p>{item.body}</p>}<small>クリックで開く</small></>
        : <><strong>{name}</strong><small>まだ登録されていません</small><button type="button" onMouseDown={event => event.preventDefault()} onClick={() => { saveLibrary(upsertItem(doc.library, { id: uid(), kind: 'info', title: name, body: '', tags: [] })); setPop(null); }}>登録する</button></>}</Floating>;
    }
  }
  return createPortal(<>{content}<PickerList editor={editor} library={doc.library} onChange={saveLibrary}/></>, host);
}
