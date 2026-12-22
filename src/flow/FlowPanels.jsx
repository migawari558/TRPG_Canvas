import React from 'react';
import { X } from 'lucide-react';
import { flowTags, searchFlowNodes } from '../flow-model.mjs';

function searchResultKind(node, headingsById) {
  if (node.type === 'sceneGroup') return 'グループ';
  if (node.type === 'sceneInfo') return '情報';
  return headingsById.has(node.data.headingId) ? '本文あり' : '本文なし';
}

export function FlowSearch({ flow, headingsById, inputRef, query, onQuery, tag, onTag, onSelect, onClose }) {
  const tags = [...new Set(flow.nodes.flatMap(flowTags))].sort((a, b) => a.localeCompare(b, 'ja'));
  const results = searchFlowNodes(flow, query, tag);
  return <section className="flow-search" aria-label="シーン検索">
    <div className="inspector-heading"><strong>シーンを探す</strong><button aria-label="シーン検索を閉じる" onClick={onClose}><X size={16}/></button></div>
    <input ref={inputRef} autoFocus aria-label="シーンを検索" placeholder="名前・メモ・タグを検索" value={query} onChange={event => onQuery(event.target.value)} onKeyDown={event => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) { onClose(); event.stopPropagation(); }
    }}/>
    <select aria-label="タグで絞り込み" value={tag} onChange={event => onTag(event.target.value)}>
      <option value="">すべてのタグ</option>
      {tags.map(name => <option key={name} value={name}>{name}</option>)}
    </select>
    <p className="small muted" role="status">{results.length}件 · 選択するとその場所へ移動</p>
    <div className="flow-search-results">
      {results.map(node => <button key={node.id} onClick={() => onSelect(node)}>
        <strong>{node.data.label}</strong>
        <small>{searchResultKind(node, headingsById)}{flowTags(node).length ? ` · ${flowTags(node).join(' / ')}` : ''}</small>
      </button>)}
      {!results.length && <p>一致するシーンがありません。</p>}
    </div>
  </section>;
}

export function EdgeLabelEditor({ value, onChange, onSave, onClose }) {
  return <form className="flow-edge-editor nodrag nopan" style={{ left: value.x, top: value.y }} onPointerDown={event => event.stopPropagation()} onSubmit={event => { event.preventDefault(); onSave(); }}>
    <label>分岐条件<input autoFocus aria-label="線の分岐条件" maxLength={100} placeholder="例：判定成功 / 手がかりを入手" value={value.label} onChange={event => onChange({ ...value, label: event.target.value })} onKeyDown={event => {
      if (event.nativeEvent.isComposing && event.key === 'Enter') event.preventDefault();
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) { onClose(); event.stopPropagation(); }
    }}/></label>
    <div><button type="button" onClick={onClose}>キャンセル</button><button type="submit">保存</button></div>
  </form>;
}
