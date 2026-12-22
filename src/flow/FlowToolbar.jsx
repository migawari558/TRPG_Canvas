import React from 'react';
import { AlignHorizontalJustifyStart, Keyboard, Layers, Link2, Plus, Search, Trash2 } from 'lucide-react';
import { isSceneNode } from '../flow-model.mjs';

const flowShortcuts = [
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
  return <details className="flow-shortcuts" onKeyDown={event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.currentTarget.open = false;
    event.currentTarget.querySelector('summary').focus();
  }}>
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

export default function FlowToolbar({ flow, headings, searchOpen, connecting, selectionCount, canMoveSelection, moveTargets, onArrange, onToggleSearch, onConnect, onMoveSelection, onDeleteSelection, onAdd, onImportHeadings, onUngroup }) {
  const sceneCount = flow.nodes.filter(isSceneNode).length;
  const groupCount = flow.nodes.filter(node => node.type === 'sceneGroup').length;
  return <div className="flow-toolbar">
    <div><strong>フローチャート</strong><span>{sceneCount} シーン · {groupCount} グループ · {flow.edges.length} つながり</span></div>
    <div className="flow-actions">
      <button title="接続の順序に合わせて左から右に配置" disabled={!flow.nodes.length} onClick={onArrange}><AlignHorizontalJustifyStart size={16}/>左→右に整列</button>
      <button title="シーンを探す（P / /）" aria-expanded={searchOpen} onClick={onToggleSearch}><Search size={16}/>検索</button>
      <button aria-pressed={connecting} title="線でつなぐ（C）" onClick={onConnect}><Link2 size={16}/>線でつなぐ</button>
      {canMoveSelection && <BulkMove groups={moveTargets} onMove={onMoveSelection}/>}
      <button disabled={!selectionCount} aria-label="選択したフローを削除" onClick={onDeleteSelection}><Trash2 size={16}/>選択を削除{selectionCount ? `（${selectionCount}）` : ''}</button>
      <button className="group-action" onClick={() => onAdd('group')}><Layers size={16}/>グループ</button>
      <ShortcutHelp/>
      <details className="flow-legacy flow-more">
        <summary>その他</summary>
        <div className="flow-more-panel">
          <button disabled={!headings.some(heading => heading.id && heading.level <= 2)} onClick={onImportHeadings}>H1をグループ・H2をシーンに</button>
          {flow.nodes.some(node => node.parentId) && <button aria-label="グループを解除" onClick={onUngroup}>グループをすべて解除</button>}
        </div>
      </details>
      <button onClick={() => onAdd('scene')}><Plus size={16}/>シーン</button>
    </div>
  </div>;
}
