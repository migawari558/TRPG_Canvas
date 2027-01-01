import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { collectManuscript, reveal } from './manuscript.js';

// The list can be a moment old, so find the very same pin again before acting on it.
function locate(editor, item) {
  const matches = collectManuscript(editor.state.doc).todos.filter(todo => todo.node === item.node);
  return matches.sort((a, b) => Math.abs(a.pos - item.pos) - Math.abs(b.pos - item.pos))[0];
}

// keepOpen: completing leaves the panel as it is (the phone's panel covers the manuscript).
export default function TodoTab({ editor, todos, onShowEditor, keepOpen, emptyHint }) {
  const [, setCompleted] = useState(0);
  function jump(item) {
    const found = locate(editor, item);
    if (!found) return;
    onShowEditor();
    // The caret goes after the pin, so that typing does not overwrite it.
    requestAnimationFrame(() => { if (!editor.isDestroyed) reveal(editor, found.pos, found.pos + 1); });
  }
  function complete(item) {
    const found = locate(editor, item);
    if (!found || editor.view.composing) return;
    if (!keepOpen) onShowEditor();
    editor.view.dispatch(editor.state.tr.delete(found.pos, found.pos + 1));
    // Focus stays in the manuscript so that Ctrl+Z brings the pin back.
    if (!keepOpen) requestAnimationFrame(() => { if (!editor.isDestroyed) editor.view.focus(); });
    setCompleted(value => value + 1);
  }
  const current = editor ? todos.filter(item => locate(editor, item)) : [];
  if (!current.length) return <p className="panel-empty">{emptyHint || <>本文に<kbd>[TODO: メモ]</kbd>と入力するか、<kbd>Ctrl+Shift+M</kbd>で「あとで書く」場所に目印を置けます。</>}</p>;
  return <ul className="panel-list" aria-label="本文のTODO">{current.map((item, index) => <li key={`${item.pos}-${index}`} className="panel-row">
    <button type="button" className="panel-row-main" onClick={() => jump(item)}>
      <span className={item.memo ? 'panel-title' : 'panel-title panel-muted'}>{item.memo || 'メモなし'}</span>
      <small>{item.heading || '見出しより前'}</small>
    </button>
    <div className="panel-actions"><button type="button" aria-label={`完了: ${item.memo || 'メモなし'}`} title="目印を消します（Ctrl+Zで戻せます）" onClick={() => complete(item)}><Check size={13}/>完了</button></div>
  </li>)}</ul>;
}
