import React from 'react';
import { AlignHorizontalJustifyStart, ExternalLink, Keyboard, Layers, Link2, MoreHorizontal, Plus, Search, Trash2, Undo2 } from 'lucide-react';

const flowShortcuts = [
  ['背景をドラッグ', '画面を移動'],
  ['Shift＋ドラッグ', '範囲選択'],
  ['Ctrl / ⌘＋クリック', '複数選択'],
  ['N', 'シーンを追加'],
  ['Shift+N', '次のシーンを追加して接続'],
  ['G', 'グループを追加'],
  ['I', '選択したシーンに情報を追加'],
  ['C', 'カード同士を接続'],
  ['F2', '選択したカードの名前を編集'],
  ['P または /', 'シーン・情報を検索'],
  ['F', '全体を表示'],
  ['Delete / Backspace', '選択した項目を削除'],
  ['Esc', '接続や編集を閉じる'],
];

function ShortcutHelp() {
  return <details className="flow-shortcuts" onKeyDown={closeOnEscape}>
    <summary><Keyboard size={16} aria-hidden="true"/>ショートカット</summary>
    <dl className="flow-shortcut-list">
      {flowShortcuts.map(([key, action]) => <React.Fragment key={key}>
        <dt><kbd>{key}</kbd></dt><dd>{action}</dd>
      </React.Fragment>)}
    </dl>
  </details>;
}

function BulkMove({ groups, onMove }) {
  return <label className="bulk-group">まとめて移動<select aria-label="選択したカードをグループへ移動" value="" onChange={event => onMove(event.target.value === '__outside' ? '' : event.target.value)}>
    <option value="" disabled>グループを選択</option>
    <option value="__outside">グループの外</option>
    {groups.map(group => <option key={group.id} value={group.id}>{group.data.label}</option>)}
  </select></label>;
}

// Escape closes an open menu and returns focus to its summary.
function closeOnEscape(event) {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  event.currentTarget.open = false;
  event.currentTarget.querySelector('summary').focus();
}

export default function FlowToolbar({ flow, heading, onOpenWindow, onReturnWindow, searchOpen, connecting, selectionCount, canMoveSelection, moveTargets, onArrange, onToggleSearch, onConnect, onMoveSelection, onDeleteSelection, onAdd, onUngroup }) {
  const closeMenu = event => { event.currentTarget.closest('.flow-more').open = false; };
  return <div className="flow-toolbar">
    {heading && <div className="flow-heading">{heading}</div>}
    <div className="flow-actions">
      {canMoveSelection && <BulkMove groups={moveTargets} onMove={onMoveSelection}/>}
      {selectionCount > 0 && <button aria-label="選択した項目を削除" onClick={onDeleteSelection}><Trash2 size={16}/>選択を削除（{selectionCount}）</button>}
      <button aria-pressed={connecting} title="線でつなぐ（C）" onClick={onConnect}><Link2 size={16}/>線でつなぐ</button>
      <button title="シーンを探す（P / /）" aria-expanded={searchOpen} onClick={onToggleSearch}><Search size={16}/>検索</button>
      {onOpenWindow && <button onClick={onOpenWindow}><ExternalLink size={16}/>別ウィンドウで開く</button>}
      {onReturnWindow && <button onClick={onReturnWindow}><Undo2 size={16}/>元のウィンドウに戻す</button>}
      <details className="flow-legacy flow-more" onKeyDown={closeOnEscape}>
        <summary><MoreHorizontal size={16} aria-hidden="true"/>その他</summary>
        <div className="flow-more-panel">
          <button title="グループを追加（G）" onClick={event => { closeMenu(event); onAdd('group'); }}><Layers size={16}/>グループを追加</button>
          <button title="接続の順序に合わせて左から右に配置" disabled={!flow.nodes.length} onClick={event => { closeMenu(event); onArrange(); }}><AlignHorizontalJustifyStart size={16}/>左→右に整列</button>
          {flow.nodes.some(node => node.parentId) && <button aria-label="グループを解除" onClick={event => { closeMenu(event); onUngroup(); }}>グループをすべて解除</button>}
          <ShortcutHelp/>
        </div>
      </details>
      <button className="add-scene" onClick={() => onAdd('scene')}><Plus size={16}/>シーンを追加</button>
    </div>
  </div>;
}
