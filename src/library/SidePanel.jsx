import React, { useEffect, useMemo } from 'react';
import { FileText, ListTodo, StickyNote, UserRound } from 'lucide-react';
import { normalizeLibrary } from '../library-model.mjs';
import WritingNotes from '../WritingNotes.jsx';
import InfoTab, { groupOf } from './InfoTab.jsx';
import TodoTab from './TodoTab.jsx';
import { collectManuscript } from './manuscript.js';

const tabs = [['npc', 'NPC', UserRound], ['info', '情報', FileText], ['notes', 'メモ', StickyNote], ['todo', 'TODO', ListTodo]];
const tabIds = tabs.map(([id]) => id);

// The right-hand panel of the desktop app: NPCs, reference items, notes and TODO pins.
// `openItem` ({ id }) asks it to show one library item; onItemShown clears the request.
export default function SidePanel({ tab, onTab, doc, documentKey, editor, editorContent, openItem, onItemShown, onOpenItem, onChange, onShowEditor, todoProps, ...notes }) {
  const current = tabIds.includes(tab) ? tab : 'notes';
  // Recomputed with the delayed editorContent, not on every keystroke.
  const manuscript = useMemo(() => editor && !editor.isDestroyed ? collectManuscript(editor.state.doc) : { todos: [], blocks: [], names: new Set(), mentions: () => false }, [editor, editorContent]);
  const count = manuscript.todos.length, label = tabs[tabIds.indexOf(current)][1];
  useEffect(() => {
    if (!openItem) return;
    const item = normalizeLibrary(doc.library).items.find(entry => entry.id === openItem.id);
    if (item) onTab(groupOf(item.kind)); else onItemShown?.();
  }, [openItem]);
  function move(event) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = tabIds[(tabIds.indexOf(current) + step + tabIds.length) % tabIds.length];
    onTab(next);
    event.currentTarget.parentElement.querySelector(`[data-tab="${next}"]`).focus();
  }
  const header = <>
    <h2 className="panel-name">{label}</h2>
    <div className="panel-tabs" role="tablist" aria-label="右パネル">{tabs.map(([id, name, Icon]) => {
      const full = id === 'todo' && count ? `${name}（${count}件）` : name;
      return <button key={id} type="button" role="tab" data-tab={id} aria-label={full} title={full} aria-selected={current === id} tabIndex={current === id ? 0 : -1} onClick={() => onTab(id)} onKeyDown={move}>
        <Icon size={15} aria-hidden="true"/>{id === 'todo' && count > 0 && <span className="panel-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
      </button>;
    })}</div>
  </>;
  const panel = current === 'notes' ? null : <div className="panel-body" role="tabpanel" aria-label={label} key={`${documentKey}-${current}`}>
    {current === 'todo'
      ? <TodoTab editor={editor} todos={manuscript.todos} onShowEditor={onShowEditor} {...todoProps}/>
      : <InfoTab group={current} doc={doc} editor={editor} manuscript={manuscript} openItem={openItem} onItemShown={onItemShown} onOpenItem={onOpenItem} onChange={onChange} onShowEditor={onShowEditor}/>}
  </div>;
  // Keyed so that undo can never bring back another scenario's notes.
  return <WritingNotes key={documentKey} {...notes} onChange={writingNotes => onChange({ writingNotes })} tabs={header} panel={panel}/>;
}
