import React, { useEffect, useRef } from 'react';
import { BaseEdge, EdgeLabelRenderer, Handle, Position, useInternalNode } from '@xyflow/react';
import { ArrowLeftRight, Trash2 } from 'lucide-react';
import { kindLabel } from '../library-model.mjs';
import { bodyLine, linkGeometry } from './relations-model.mjs';

export const composing = event => event.nativeEvent.isComposing || event.keyCode === 229;

const sides = [['top', Position.Top], ['right', Position.Right], ['bottom', Position.Bottom], ['left', Position.Left]];

function NameInput({ naming }) {
  const input = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);
  return <><input ref={input} className="relation-name-input nodrag nopan" aria-label="NPCの名前" aria-invalid={!!naming.error} placeholder="名前を入力" maxLength={120} value={naming.value}
    onChange={event => naming.change(event.target.value)}
    onBlur={() => naming.finish(true)}
    onKeyDown={event => {
      // Ctrl+S still reaches the app, which saves the name being typed.
      if (!((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's')) event.stopPropagation();
      if (composing(event)) return;
      if (event.key === 'Enter') { event.preventDefault(); naming.finish(true, true); }
      else if (event.key === 'Escape') { event.preventDefault(); naming.finish(false, true); }
    }}/>{naming.error && <small className="relation-name-error" role="alert">{naming.error}</small>}</>;
}

function Card({ data }) {
  const { item, naming } = data;
  const line = bodyLine(item.body);
  return <div className="relation-card">
    {naming ? <NameInput naming={naming}/> : <>
      <div className="relation-card-head">
        <strong title={item.title}>{item.title || '名前なし'}</strong>
        {item.kind !== 'npc' && <small>{kindLabel(item.kind)}</small>}
      </div>
      {line && <p>{line}</p>}
    </>}
    {/* Rendered while naming too: the canvas only measures handles when a card first appears. */}
    {sides.map(([id, position]) => <Handle key={id} id={id} type="source" position={position} isConnectable={!naming}/>)}
  </div>;
}

function Link({ id, source, target, data, selected }) {
  const from = useInternalNode(source), to = useInternalNode(target);
  if (!from || !to) return null;
  const { path, label } = linkGeometry(data.link, from.internals.positionAbsolute, to.internals.positionAbsolute, data.slot);
  const active = selected || data.active;
  const color = active ? 'var(--theme-accent)' : 'var(--theme-muted)';
  const marker = `relation-arrow-${id}`.replace(/[^\w-]/g, '_');
  return <>
    <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" style={{ fill: color }}/></marker></defs>
    <BaseEdge id={id} path={path} markerEnd={`url(#${marker})`} interactionWidth={18} style={{ stroke: color, strokeWidth: active ? 2 : 1.25 }}/>
    {data.link.label && <EdgeLabelRenderer>
      <button type="button" className={`relation-label nodrag nopan ${active ? 'active' : ''}`} data-link={id} title={data.link.label}
        aria-label={`${data.names}：${data.link.label}（関係を編集）`} style={{ transform: `translate(-50%,-50%) translate(${label.x}px,${label.y}px)` }}
        onClick={event => { event.stopPropagation(); data.open(id); }}>{data.link.label}</button>
    </EdgeLabelRenderer>}
  </>;
}

export const nodeTypes = { relationCard: Card };
export const edgeTypes = { relationLink: Link };

export function LinkEditor({ editor, names, onDraft, onFinish, onReverse, onDelete, touch }) {
  const box = useRef(null), input = useRef(null);
  // A new line asks for its label at once; an existing one stays deletable with the Delete key.
  useEffect(() => {
    const frame = requestAnimationFrame(() => (editor.fresh ? input : box).current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [editor.id]);
  return <div ref={box} className="relation-editor" role="dialog" aria-label="関係の編集" tabIndex={-1} style={{ left: editor.x, top: editor.y }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) onFinish(true); }}
    onKeyDown={event => {
      if (composing(event)) { event.stopPropagation(); return; }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onFinish(false, true); }
      else if (event.key === 'Enter' && event.target === box.current) { event.preventDefault(); input.current.focus(); }
    }}>
    <div className="relation-editor-names">{names}</div>
    <input ref={input} aria-label="関係" placeholder="例: 幼なじみ、恨んでいる" maxLength={60} value={editor.draft}
      onChange={event => onDraft(event.target.value)}
      onKeyDown={event => { if (event.key === 'Enter' && !composing(event)) { event.preventDefault(); event.stopPropagation(); onFinish(true, true); } }}/>
    <div className="relation-editor-actions">
      <button type="button" onClick={onReverse}><ArrowLeftRight size={14}/>向きを逆に</button>
      <button type="button" onClick={onDelete}><Trash2 size={14}/>削除</button>
      {touch && <button type="button" className="relation-editor-done" onClick={() => onFinish(true, true)}>保存</button>}
    </div>
  </div>;
}
