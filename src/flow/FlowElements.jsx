import React from 'react';
import { BaseEdge, getBezierPath, Handle, Position } from '@xyflow/react';
import { ChevronDown, ChevronRight, FileText, Info, Layers } from 'lucide-react';

function SceneNode({ data, selected }) {
  const manuscriptStatus = data.heading ? '本文あり' : data.headingId ? 'リンク先なし' : '本文なし';
  const memo = data.memo?.trim();
  return <div className={`scene-node flow-node-card ${memo ? 'has-memo' : ''} ${selected ? 'selected' : ''}`}>
    <Handle type="target" position={Position.Left}/>
    <FileText size={16} className="flow-node-icon" aria-label="シーン"/>
    <div className="flow-node-copy">
      <div className="node-label" title={data.label}>{data.label || '無題のシーン'}</div>
      <div className="flow-node-meta">{manuscriptStatus}{data.informationCount > 0 && ` · 情報 ${data.informationCount}件`}</div>
      {memo && <p className="flow-node-memo">{memo}</p>}
    </div>
    <Handle type="source" position={Position.Right}/>
    <Handle id="information" type="source" position={Position.Bottom} isConnectable={false} className="information-handle"/>
  </div>;
}

function InformationNode({ data, selected }) {
  return <div className={`scene-node flow-node-card information-node ${selected ? 'selected' : ''}`}>
    <Handle type="target" position={Position.Left} isConnectable={false}/>
    <Info size={16} className="flow-node-icon" aria-label="情報"/>
    <div className="flow-node-copy">
      <div className="node-label" title={data.label}>{data.label || '無題の情報'}</div>
      <div className="flow-node-meta" title={data.condition || data.ownerLabel}>{data.condition || data.ownerLabel || '提示するシーンが未設定'}</div>
    </div>
  </div>;
}

function SceneGroup({ data, selected }) {
  return <div className={`scene-group ${selected ? 'selected' : ''}`}>
    <Handle type="target" position={Position.Left}/>
    <div className="group-heading">
      <button className="group-collapse nodrag nopan" aria-label={`${data.label}を${data.collapsed ? '展開' : '折りたたむ'}`} aria-expanded={!data.collapsed} onClick={event => { event.stopPropagation(); data.toggleCollapsed(); }}>{data.collapsed ? <ChevronRight size={16}/> : <ChevronDown size={16}/>}</button>
      <Layers size={15} aria-hidden="true"/>
      <strong title={data.label}>{data.label || '無題のグループ'}</strong>
      <small>{data.childCount}件</small>
    </div>
    <Handle type="source" position={Position.Right}/>
  </div>;
}

export const nodeTypes = { scene: SceneNode, sceneGroup: SceneGroup, sceneInfo: InformationNode };

function ParallelBranch({ sourceX, sourceY, targetX, targetY, data, label, markerEnd, style }) {
  const x = (sourceX + targetX) / 2, y = (sourceY + targetY) / 2 + data.offset;
  const path = `M ${sourceX},${sourceY} C ${sourceX + 50},${sourceY} ${x - 40},${y} ${x},${y} C ${x + 40},${y} ${targetX - 50},${targetY} ${targetX},${targetY}`;
  return <BaseEdge path={path} label={label} labelX={x} labelY={y} markerEnd={markerEnd} style={style}/>;
}
function InformationLink({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style }) {
  // Keep a shared spine beside the cards so several information links never
  // run through the preceding information card.
  const spine = Math.min(sourceX - 110, targetX) - 10;
  const path = sourcePosition === Position.Bottom && targetPosition === Position.Left
    ? `M ${sourceX},${sourceY} L ${sourceX},${sourceY + 20} L ${spine},${sourceY + 20} L ${spine},${targetY} L ${targetX},${targetY}`
    : getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })[0];
  return <BaseEdge path={path} style={style}/>;
}
export const edgeTypes = { parallelBranch: ParallelBranch, informationLink: InformationLink };
