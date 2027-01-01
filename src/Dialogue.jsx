import React, { useEffect, useRef, useState } from 'react';
import { Node, mergeAttributes, wrappingInputRule } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import { cleanSpeaker } from './dialogue-markdown.mjs';

function DialogueView({ node, updateAttributes, editor, getPos }) {
  const [speaker, setSpeaker] = useState(node.attrs.speaker || '');
  const composing = useRef(false), input = useRef();
  // Names to offer (desktop only) and the highlighted one; -1 leaves the keys as they were.
  const [names, setNames] = useState([]), [highlight, setHighlight] = useState(-1);
  function suggest(value) {
    const all = editor.storage.dialogue.suggestions?.(getPos()) || [];
    const needle = value.trim().toLowerCase();
    setNames(all.filter(name => name !== value && name.toLowerCase().includes(needle)).slice(0, 6));
    setHighlight(-1);
  }
  function enterLine(value) { save(value); setNames([]); editor.chain().focus().setTextSelection(getPos() + 2).run(); }
  // Touch keyboards compose all the time: offer names then too, and apply one only after the
  // field has committed its own text.
  const touch = () => !!editor.storage.dialogue.touch;
  function choose(name) {
    // Blur saves what the field shows, so show the chosen name before leaving it.
    const apply = () => { input.current.value = name; setSpeaker(name); enterLine(name); };
    if (!composing.current) { apply(); return; }
    input.current.blur();
    setTimeout(apply, 50);
  }
  useEffect(() => { if (!composing.current) setSpeaker(node.attrs.speaker || ''); }, [node.attrs.speaker]);
  useEffect(() => { if (!node.attrs.speaker) input.current?.focus(); }, []);
  function save(value) { updateAttributes({ speaker: cleanSpeaker(value) }); }
  return <NodeViewWrapper as="section" className="dialogue" data-dialogue="true" data-speaker={node.attrs.speaker} onKeyDownCapture={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); const position = getPos() + node.nodeSize; editor.chain().insertContentAt(position, { type: 'paragraph' }).setTextSelection(position + 1).focus().run(); } }}>
    <div className="dialogue-speaker" contentEditable={false}><input ref={input} aria-label="セリフの話者名" maxLength={80} value={speaker} style={{ width: `${Math.min(14, Math.max(3, [...speaker].length))}em` }} placeholder="話者名" onCompositionStart={() => { composing.current = true; if (!touch()) setNames([]); }} onCompositionEnd={event => { composing.current = false; setSpeaker(event.currentTarget.value); save(event.currentTarget.value); suggest(event.currentTarget.value); }} onChange={event => { setSpeaker(event.target.value); if (!composing.current && !event.nativeEvent.isComposing) { save(event.target.value); suggest(event.target.value); } else if (touch()) suggest(event.target.value); }} onFocus={event => suggest(event.target.value)} onBlur={event => { save(event.target.value); if (document.activeElement !== event.target) setNames([]); }} onKeyDown={event => {
      if (event.nativeEvent.isComposing || event.keyCode === 229) return;
      if (names.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); const down = event.key === 'ArrowDown'; setHighlight(highlight < 0 ? (down ? 0 : names.length - 1) : (highlight + (down ? 1 : names.length - 1)) % names.length); return; }
      if (names.length && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setNames([]); return; }
      if (names[highlight] && (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey))) { event.preventDefault(); choose(names[highlight]); return; }
      if (event.key === 'Enter') { event.preventDefault(); enterLine(event.currentTarget.value); }
    }}/>{names.length > 0 && <div className="speaker-suggestions" role="listbox" aria-label="話者の候補">{names.map((name, index) => <button key={name} type="button" role="option" tabIndex={-1} aria-selected={index === highlight} onMouseEnter={() => setHighlight(index)} onMouseDown={event => event.preventDefault()} onClick={() => choose(name)}>{name}</button>)}</div>}</div>
    <NodeViewContent className="dialogue-body"/>
  </NodeViewWrapper>;
}

export const Dialogue = Node.create({
  name: 'dialogue', group: 'block', content: 'paragraph+', defining: true, priority: 110,
  addStorage() { return { suggestions: null }; },
  addAttributes() { return { speaker: { default: '', parseHTML: element => cleanSpeaker(element.getAttribute('data-speaker') || element.querySelector('.dialogue-speaker')?.textContent), renderHTML: attrs => ({ 'data-speaker': cleanSpeaker(attrs.speaker) }) } }; },
  parseHTML() { return [{ tag: 'section[data-dialogue]', contentElement: '.dialogue-body' }]; },
  renderHTML({ HTMLAttributes, node }) { return ['section', mergeAttributes(HTMLAttributes, { 'data-dialogue': 'true', class: 'dialogue' }), ['div', { class: 'dialogue-speaker', 'data-dialogue-speaker': 'true' }, cleanSpeaker(node.attrs.speaker)], ['div', { class: 'dialogue-body' }, 0]]; },
  addNodeView() { return ReactNodeViewRenderer(DialogueView); },
  addInputRules() { return [wrappingInputRule({ find: /^::\s*(.{1,80}?)\s$/, type: this.type, getAttributes: match => ({ speaker: cleanSpeaker(match[1]) }),
    // Another speaker starts a block of their own instead of joining the line above.
    joinPredicate: (match, previous) => previous.attrs.speaker === cleanSpeaker(match[1]) })]; },
  addCommands() { return { insertDialogue: () => ({ commands }) => commands.insertContent({ type: this.name, attrs: { speaker: '' }, content: [{ type: 'paragraph' }] }) }; },
  addKeyboardShortcuts() { return {
    'Mod-Shift-d': () => this.editor.chain().focus().insertDialogue().run(),
    'Mod-Enter': () => { const { $from } = this.editor.state.selection; for (let depth = $from.depth; depth > 0; depth--) { if ($from.node(depth).type.name !== this.name) continue; const position = $from.after(depth); return this.editor.chain().insertContentAt(position, { type: 'paragraph' }).setTextSelection(position + 1).run(); } return false; }
  }; }
});
