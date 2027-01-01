import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Heading, Plus, X } from 'lucide-react';
import { afterComposition } from './composition.js';
import { useBack } from './back.js';

// Buttons address `controls` by position: see the list in Editor.jsx.
const headings = [4, 5, 6, 7];
const inserts = [[15, '画像'], [17, '区切り線'], [16, 'コード']];
const formats = [[1, '斜体'], [2, '下線'], [8, '箇条書き'], [9, '番号付き'], [10, 'チェック'], [3, '検索と置換']];

export default function MobileEditorToolbar({ editor, controls, syntax, disabled }) {
  const toolbar = useRef(null), strip = useRef(null);
  const [menu, setMenu] = useState(null);

  function closeMenus() {
    toolbar.current?.querySelectorAll('details[open]').forEach(item => { item.open = false; });
    setMenu(null);
  }
  useBack(!!menu, closeMenus);

  // The right edge fades while more buttons are waiting beyond it.
  useEffect(() => {
    const element = strip.current;
    const update = () => element.classList.toggle('more', element.scrollLeft + element.clientWidth < element.scrollWidth - 1);
    const observer = new ResizeObserver(update);
    observer.observe(element); element.addEventListener('scroll', update); update();
    return () => { observer.disconnect(); element.removeEventListener('scroll', update); };
  }, []);

  useEffect(() => {
    const dismiss = event => { if (!toolbar.current?.contains(event.target)) closeMenus(); };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);

  const run = action => { closeMenus(); afterComposition(editor, action); };

  function button(index, text) {
    const [Icon, label, action, active] = controls[index];
    return <button key={label} type="button" disabled={disabled} aria-label={label}
      aria-pressed={!!active} className={active ? 'active' : ''} title={`${label}\n記法: ${syntax[index]}`}
      onClick={() => run(action)}>
      <Icon size={20}/>{text && <span>{text}</span>}
    </button>;
  }

  function sheet(label, Icon, content) {
    return <details className="mobile-format-menu" onToggle={event => {
      if (event.currentTarget.open) {
        toolbar.current.querySelectorAll('details[open]').forEach(other => { if (other !== event.currentTarget) other.open = false; });
        setMenu(label);
      } else if (!toolbar.current.querySelector('details[open]')) setMenu(null);
    }}>
      <summary aria-label={label} title={label}><Icon size={20}/></summary>
      <div className="mobile-format-shade" aria-hidden="true" onClick={closeMenus}/>
      <div className="mobile-format-options" role="group" aria-label={label}>
        <header className="mobile-sheet-title"><h1>{label}</h1><button type="button" className="mobile-drawer-close" aria-label={`${label}を閉じる`} onClick={closeMenus}><X size={20}/></button></header>
        <div className="mobile-format-grid">{content}</div>
      </div>
    </details>;
  }

  return <div className="editor-toolbar mobile-editor-toolbar" ref={toolbar} role="toolbar" aria-label="本文の書式"
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget) closeMenus(); }}>
    <div className="mobile-toolbar-strip" ref={strip}>
      {/* TODO stays in sight even at 320px, where four buttons fit. */}
      {sheet('見出し', Heading, headings.map(index => button(index, controls[index][1].replace(/（.*）/, ''))))}
      {button(13)}{button(14)}{button(11)}{button(12)}{button(0)}
    </div>
    <span className="mobile-toolbar-spacer"/>
    {button(18)}{button(19)}
    {sheet('挿入', Plus, <>
      <button type="button" disabled={disabled} onClick={() => run(() => editor.storage.referencePicker.recall?.())}><BookOpen size={20}/><span>情報を呼び出す</span></button>
      {inserts.map(([index, text]) => button(index, text))}
      <h2>文字と段落</h2>
      {formats.map(([index, text]) => button(index, text))}
    </>)}
  </div>;
}
