import React, { useRef, useState } from 'react';
import { FileText, Info, Trash2, X } from 'lucide-react';
import { canJoinGroup, flowTags, isSceneNode } from '../flow-model.mjs';

function InspectorField({ as: Field = 'input', inputRef, value, onValue, ...props }) {
  const [draft, setDraft] = useState(null);
  const composing = useRef(false);
  return <Field {...props} ref={inputRef} value={draft ?? value}
    onCompositionStart={event => { composing.current = true; setDraft(event.currentTarget.value); }}
    onCompositionEnd={event => { composing.current = false; setDraft(null); onValue(event.currentTarget.value); }}
    onInput={event => {
      if (composing.current || event.nativeEvent.isComposing) setDraft(event.currentTarget.value);
    }}
    onChange={event => {
      if (!composing.current && !event.nativeEvent.isComposing) onValue(event.currentTarget.value);
    }}/>;
}

function TagsEditor({ node, onChange }) {
  const [value, setValue] = useState(flowTags(node).join('、'));
  return <label>タグ<input aria-label="シーンのタグ" value={value} maxLength={200} placeholder="必須情報、任意イベント、未執筆" onChange={event => setValue(event.target.value)} onBlur={() => onChange([...new Set(value.split(/[,、]/).map(tag => tag.trim()).filter(Boolean))])}/><small>読点またはカンマで区切る · 本文には含まれません</small></label>;
}

function SceneRelations({ scene, flow, onJump }) {
  const byId = new Map(flow.nodes.map(node => [node.id, node]));
  const information = flow.nodes.filter(node => node.type === 'sceneInfo' && node.data.sceneId === scene.id);
  const outgoing = flow.edges.filter(edge => edge.source === scene.id && byId.has(edge.target));
  const incoming = flow.edges.filter(edge => edge.target === scene.id && byId.has(edge.source));

  function connections(edges, endpoint, label) {
    if (!edges.length) return null;
    return <section className="flow-relation-section">
      <h4>{label}</h4>
      {edges.map(edge => {
        const node = byId.get(edge[endpoint]);
        return <button type="button" key={edge.id} onClick={() => onJump(node)}>
          <strong>{node.data.label}</strong>
          {edge.label && <span>{edge.label}</span>}
        </button>;
      })}
    </section>;
  }

  return <div className="flow-relations">
    {information.length > 0 && <section className="flow-relation-section">
      <h4>提示する情報 · {information.length}件</h4>
      {information.map(node => <button type="button" key={node.id} onClick={() => onJump(node)}>
        <strong>{node.data.label || '無題の情報'}</strong>
        {node.data.condition && <span>開示条件 · {node.data.condition}</span>}
        {node.data.memo && <p>{node.data.memo}</p>}
      </button>)}
    </section>}
    {connections(outgoing, 'target', '次のシーン')}
    {connections(incoming, 'source', '前のシーン')}
  </div>;
}

const kinds = {
  scene: { heading: 'シーン', name: 'シーン名', remove: 'シーン' },
  sceneGroup: { heading: 'グループ', name: 'グループ名', remove: 'グループ枠' },
  sceneInfo: { heading: '情報', name: '情報名', remove: '情報' },
  edge: { heading: 'つながりの編集', name: '条件・ラベル', remove: 'つながり' },
};

function SceneFields({ scene, flow, linkedHeading, onUpdate, onWrite, onAddInformation, onJump }) {
  return <>
    <label>シーンメモ<InspectorField key={scene.id} as="textarea" rows={4} maxLength={500} aria-label="シーンメモ" value={scene.data.memo || ''} onValue={memo => onUpdate({ memo })} placeholder="このシーンで起こること、出す手がかりなど"/></label>
    <div className="flow-inspector-actions">
      <button className="primary-button" onClick={() => onWrite(scene.id)}><FileText size={16}/>{linkedHeading ? '本文を開く' : '本文を書く'}</button>
      <button className="secondary-button" onClick={() => onAddInformation(scene.id)}><Info size={16}/>情報を追加</button>
    </div>
    <SceneRelations scene={scene} flow={flow} onJump={onJump}/>
  </>;
}

function InformationFields({ information, scenes, owner, onUpdate }) {
  return <>
    <label>提示するシーン<select aria-label="情報を提示するシーン" value={owner?.id || ''} onChange={event => onUpdate({ sceneId: event.target.value || null })}>
      <option value="">未設定</option>
      {scenes.map(scene => <option key={scene.id} value={scene.id}>{scene.data.label}</option>)}
    </select></label>
    <label>情報の内容<InspectorField key={information.id} as="textarea" rows={5} aria-label="情報の内容" maxLength={2000} value={information.data.memo || ''} onValue={memo => onUpdate({ memo })}/></label>
    <label>開示条件<input aria-label="情報の開示条件" maxLength={200} placeholder="例：目星成功 / NPCに質問する" value={information.data.condition || ''} onChange={event => onUpdate({ condition: event.target.value })}/></label>
    <p className="muted small">破線は情報の紐づけです。本文には自動挿入されません。</p>
  </>;
}

function HeadingLink({ node, headings, linkedHeading, onUpdate, onNavigate }) {
  return <details className="existing-link">
    <summary>既存の本文と紐づける</summary>
    <label>対応する目次<select aria-label="対応する目次" value={node.data.headingId || ''} onChange={event => onUpdate({ headingId: event.target.value || null })}>
      <option value="">紐づけなし</option>
      {node.data.headingId && !linkedHeading && <option value={node.data.headingId}>見出しが削除されています</option>}
      {headings.map(heading => <option key={heading.id || heading.index} value={heading.id || ''}>{'　'.repeat(heading.depth)}{heading.text}</option>)}
    </select></label>
    {linkedHeading && <button className="jump-button" onClick={() => onNavigate(linkedHeading)}><FileText size={16}/>対応する本文へ</button>}
  </details>;
}

function NodeFields({ node, flow, headings, linkedHeading, onUpdate, onMoveToGroup, onWrite, onAddInformation, onJump, onNavigate }) {
  const isInformation = node.type === 'sceneInfo';
  const scenes = flow.nodes.filter(isSceneNode);
  const owner = isInformation ? scenes.find(scene => scene.id === node.data.sceneId) : null;
  const groups = flow.nodes.filter(group => group.type === 'sceneGroup' && canJoinGroup(flow, node.id, group.id));
  return <>
    {isSceneNode(node) && <SceneFields scene={node} flow={flow} linkedHeading={linkedHeading} onUpdate={onUpdate} onWrite={onWrite} onAddInformation={onAddInformation} onJump={onJump}/>}
    {owner && <button className="jump-button" onClick={() => onJump(owner)}>提示するシーンへ</button>}
    <TagsEditor key={node.id} node={node} onChange={tags => onUpdate({ tags })}/>
    <label>所属グループ<select aria-label="所属グループ" value={node.parentId || ''} onChange={event => onMoveToGroup(event.target.value)}>
      <option value="">グループの外</option>
      {groups.map(group => <option key={group.id} value={group.id}>{group.data.label}</option>)}
    </select></label>
    {isInformation
      ? <InformationFields information={node} scenes={scenes} owner={owner} onUpdate={onUpdate}/>
      : <HeadingLink node={node} headings={headings} linkedHeading={linkedHeading} onUpdate={onUpdate} onNavigate={onNavigate}/>}
    {node.type === 'sceneGroup' && <p className="muted small">選択中に「シーン」を追加するとこの中に配置します。枠のサイズは中のシーンに合わせて自動調整されます。ドラッグでまとめて移動できます。所属の変更は本文の順序・見出しを変更しません。</p>}
  </>;
}

// item is a flow node, or an edge when isEdge is set.
export default function FlowInspector({ item, isEdge, nameRef, onRename, onRemove, onClose, ...nodeProps }) {
  const kind = isEdge ? kinds.edge : kinds[item.type] || kinds.scene;
  return <aside className="flow-inspector" aria-label="選択項目の詳細">
    <div className="inspector-heading"><strong>{kind.heading}</strong><button className="icon-button" aria-label="編集を閉じる" onClick={onClose}><X size={17}/></button></div>
    <label>{kind.name}<InspectorField key={item.id} inputRef={nameRef} aria-label={kind.name} maxLength={100} value={isEdge ? item.label || '' : item.data.label} onValue={onRename}/></label>
    {!isEdge && <NodeFields node={item} {...nodeProps}/>}
    <button className="danger-link" onClick={onRemove}><Trash2 size={15}/>この{kind.remove}を削除</button>
  </aside>;
}
