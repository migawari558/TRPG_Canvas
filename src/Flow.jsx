import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, Background, Controls, MiniMap, SelectionMode, addEdge, applyNodeChanges, applyEdgeChanges, MarkerType } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Layers } from 'lucide-react';
import { uid } from './model.mjs';
import { FLOW_GRID, absolutePosition, addFlowCard, addNextScene, addSceneInformation, arrangeFlowLeftToRight, canJoinGroup, finishFlowDrag, fitFlowGroups, informationEdges, isSceneNode, moveNodesToGroup, moveToGroup, newScene, normalizeFlowScenes, projectFlowGroups, removeFlowNode, removeFlowSelection, revealFlowNode, scenesFromHeadings, snapFlowPosition, ungroupFlow, updateFlowNodeData } from './flow-model.mjs';
import { edgeTypes, nodeTypes } from './flow/FlowElements.jsx';
import FlowInspector from './flow/FlowInspector.jsx';
import { EdgeLabelEditor, FlowSearch } from './flow/FlowPanels.jsx';
import FlowToolbar from './flow/FlowToolbar.jsx';

const noSelection = { nodes: [], edges: [] };
const editableElements = 'input,textarea,select,[contenteditable="true"]';
const isMultiSelect = event => event.ctrlKey || event.metaKey || event.shiftKey;

export default function Flow({ flow, headings, onChange: persistFlow, onNavigate, onWrite }) {
  const latestFlow = useRef(flow), dragStartFlow = useRef(null);
  latestFlow.current = flow;
  const onChange = useCallback(next => {
    const fitted = fitFlowGroups(next);
    latestFlow.current = fitted;
    persistFlow(fitted);
  }, [persistFlow]);
  const [instance, setInstance] = useState(null);
  const [connecting, setConnecting] = useState(false), [connectionSource, setConnectionSource] = useState(null);
  // selected is the item shown in the inspector; selection is what React Flow highlights.
  const [selected, setSelected] = useState(null), [selection, setSelection] = useState(noSelection);
  const [focusName, setFocusName] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false), [query, setQuery] = useState(''), [tagFilter, setTagFilter] = useState('');
  const [edgeEditor, setEdgeEditor] = useState(null);
  const nameField = useRef(null), canvasRef = useRef(null), searchRef = useRef(null);
  const normalizationChecked = useRef(false);

  useEffect(() => {
    if (!focusName || !nameField.current) return;
    nameField.current.focus();
    nameField.current.select();
    setFocusName(false);
  }, [focusName, selected]);
  useEffect(() => {
    if (normalizationChecked.current) return;
    normalizationChecked.current = true;
    onChange(normalizeFlowScenes(flow));
  }, [flow, onChange]);

  const projected = useMemo(() => projectFlowGroups({ ...flow, edges: [...flow.edges, ...informationEdges(flow)] }), [flow]);
  const headingsById = useMemo(() => new Map(headings.map(heading => [heading.id, heading])), [headings]);
  const graphNodes = useMemo(() => {
    const byId = new Map(), infoCounts = new Map(), childCounts = new Map();
    for (const node of flow.nodes) {
      byId.set(node.id, node);
      if (node.type === 'sceneInfo') infoCounts.set(node.data.sceneId, (infoCounts.get(node.data.sceneId) || 0) + 1);
      if (node.parentId) childCounts.set(node.parentId, (childCounts.get(node.parentId) || 0) + 1);
    }
    return projected.nodes.map(node => ({
      ...node,
      type: isSceneNode(node) ? 'scene' : node.type,
      selected: false,
      data: {
        ...node.data,
        ownerLabel: byId.get(node.data.sceneId)?.data.label,
        informationCount: infoCounts.get(node.id) || 0,
        heading: headingsById.get(node.data.headingId),
        childCount: childCounts.get(node.id) || 0,
        toggleCollapsed: () => {
          const current = latestFlow.current, group = current.nodes.find(item => item.id === node.id);
          onChange(updateFlowNodeData(current, node.id, { collapsed: !group?.data.collapsed }));
        },
      },
    }));
  }, [headingsById, flow.nodes, onChange, projected.nodes]);
  const graphEdges = useMemo(() => projected.edges.map(edge => ({
    ...edge, selected: false,
    markerEnd: edge.data?.informationId ? undefined : { type: MarkerType.ArrowClosed },
    selectable: !edge.data?.informationId,
    style: { stroke: 'var(--theme-muted)', strokeWidth: 1.6, ...(edge.data?.informationId ? { strokeDasharray: '5 4' } : {}) },
  })), [projected.edges]);
  // Selection is applied separately so that selecting a card does not rebuild the graph.
  const nodes = useMemo(() => {
    const ids = new Set(selection.nodes);
    if (selected?.type === 'node') ids.add(selected.id);
    return graphNodes.map(node => ids.has(node.id) ? { ...node, selected: true } : node);
  }, [graphNodes, selection.nodes, selected]);
  const edges = useMemo(() => {
    const ids = new Set(selection.edges);
    if (selected?.type === 'edge') ids.add(selected.id);
    return graphEdges.map(edge => ids.has(edge.id) ? { ...edge, selected: true } : edge);
  }, [graphEdges, selection.edges, selected]);

  const findNode = id => flow.nodes.find(node => node.id === id);
  const isInformation = id => findNode(id)?.type === 'sceneInfo';
  const item = selected?.type === 'node' ? findNode(selected.id) : flow.edges.find(edge => edge.id === selected?.id);
  const selectedNodes = nodes.filter(node => !node.hidden && node.selected).map(node => node.id);
  const selectedEdges = edges.filter(edge => !edge.hidden && !edge.data?.informationId && edge.selected).map(edge => edge.id);
  const selectionCount = selectedNodes.length + selectedEdges.length;
  const selectedCardIds = selectedNodes.filter(findNode);
  const onlyCard = selectedCardIds.length === 1 ? findNode(selectedCardIds[0]) : null;
  const selectedScene = isSceneNode(onlyCard) ? onlyCard : null;
  const canMoveSelection = selectedCardIds.length > 1;
  const moveTargets = canMoveSelection ? flow.nodes.filter(group => group.type === 'sceneGroup' && !selectedCardIds.includes(group.id) && selectedCardIds.every(id => canJoinGroup(flow, id, group.id))) : [];

  function setEdges(nextEdges) { onChange({ ...flow, edges: nextEdges }); }
  function setEdgeLabel(id, label) { setEdges(flow.edges.map(edge => edge.id === id ? { ...edge, label } : edge)); }
  function updateNode(patch) { onChange(updateFlowNodeData(flow, item.id, patch)); }
  function connect(connection) { setEdges(addEdge({ ...connection, id: uid() }, flow.edges)); }

  function fit() { setTimeout(() => instance?.fitView({ padding: 0.18, duration: 250, maxZoom: 1 }), 100); }
  function centerOn(node, nodes, zoom = 0.9) {
    const point = absolutePosition(node, nodes);
    setTimeout(() => instance?.setCenter(point.x + 110, point.y + 29, { zoom, duration: 250 }), 100);
  }
  function selectNode(id, edit = false) {
    setSelected({ type: 'node', id });
    setSelection({ nodes: [id], edges: [] });
    if (edit) setFocusName(true);
  }
  function clearSelection() { setSelected(null); setSelection(noSelection); }
  function stopConnecting() { setConnecting(false); setConnectionSource(null); }

  function showAdded(next, id) {
    onChange(next);
    selectNode(id, true);
    centerOn(next.nodes.find(node => node.id === id), next.nodes);
  }
  function add(kind) {
    const target = item?.type === 'sceneGroup' ? item : selection.nodes.length === 1 ? findNode(selection.nodes[0]) : null;
    const added = addFlowCard(flow, kind, target?.type === 'sceneGroup' ? target.id : null);
    showAdded(added.flow, added.id);
  }
  function addNext(sceneId) {
    const added = addNextScene(flow, sceneId);
    showAdded(added.flow, added.id);
  }
  function addInformation(sceneId) {
    const next = addSceneInformation(flow, sceneId);
    if (next === flow) return;
    const information = next.nodes.at(-1);
    showAdded(updateFlowNodeData(next, information.parentId, { collapsed: false }), information.id);
  }
  function createFromConnection(event, connection) {
    if (connection.isValid || !connection.fromNode || !instance || !event.target.closest('.react-flow__pane')) return;
    const point = 'changedTouches' in event ? event.changedTouches[0] : event;
    const scene = newScene(snapFlowPosition(instance.screenToFlowPosition({ x: point.clientX, y: point.clientY })));
    const ends = connection.fromHandle?.type === 'target'
      ? { source: scene.id, target: connection.fromNode.id }
      : { source: connection.fromNode.id, target: scene.id };
    onChange({ ...flow, nodes: [...flow.nodes, scene], edges: addEdge({ id: uid(), ...ends }, flow.edges) });
    selectNode(scene.id, true);
  }
  function importHeadings() {
    onChange(arrangeFlowLeftToRight(scenesFromHeadings(flow, headings)));
    clearSelection(); fit();
  }
  function deleteSelection() {
    onChange(removeFlowSelection(flow, selectedNodes, selectedEdges));
    clearSelection();
  }
  function removeItem() {
    if (selected.type === 'node') onChange(removeFlowNode(flow, item.id));
    else setEdges(flow.edges.filter(edge => edge.id !== item.id));
    clearSelection();
  }
  function jumpToNode(node) {
    onChange(revealFlowNode(flow, node.id));
    selectNode(node.id);
    centerOn(node, flow.nodes, 1);
  }

  function startConnection() {
    setConnecting(true);
    setConnectionSource(onlyCard && onlyCard.type !== 'sceneInfo' ? onlyCard.id : null);
    setSelected(null);
  }
  function connectTo(id) {
    if (isInformation(id)) return;
    if (!connectionSource) { setConnectionSource(id); return; }
    if (connectionSource === id) return;
    connect({ source: connectionSource, target: id });
    stopConnecting();
  }
  function openSearch() { setSearchOpen(true); setTimeout(() => searchRef.current?.focus(), 0); }
  function editEdge(event, edge) {
    if (edge.data?.informationId) { setSelected({ type: 'node', id: edge.data.informationId }); return; }
    const rect = canvasRef.current.getBoundingClientRect();
    setSelected(null); setSearchOpen(false);
    setEdgeEditor({ id: edge.id, label: edge.label || '', x: Math.max(8, Math.min(event.clientX - rect.left, rect.width - 280)), y: Math.max(8, Math.min(event.clientY - rect.top, rect.height - 150)) });
  }

  function handleKeyDown(event) {
    if (event.isComposing || event.nativeEvent.isComposing || event.repeat || event.target.closest(editableElements)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') { stopConnecting(); setSelected(null); setSearchOpen(false); setEdgeEditor(null); }
    else if (key === 'c') startConnection();
    else if (key === 'n' && !event.shiftKey) add('scene');
    else if (key === 'n' && selectedScene) addNext(selectedScene.id);
    else if (key === 'g') add('group');
    else if (key === 'i' && selectedScene) addInformation(selectedScene.id);
    else if (key === 'p' || key === '/') openSearch();
    else if (key === 'f') fit();
    else if (key === 'f2' && onlyCard) selectNode(onlyCard.id, true);
    else if (['delete', 'backspace'].includes(key) && selectionCount) deleteSelection();
    else return;
    event.preventDefault(); event.stopPropagation();
  }

  function selectChanges(changes, kind) {
    const updates = changes.filter(change => change.type === 'select');
    if (!updates.length) return;
    setSelected(current => current && (current.type === 'node' ? 'nodes' : 'edges') === kind && updates.some(change => change.id === current.id && !change.selected) ? null : current);
    setSelection(current => {
      const ids = new Set(current[kind]);
      updates.forEach(change => change.selected ? ids.add(change.id) : ids.delete(change.id));
      return { ...current, [kind]: [...ids] };
    });
  }
  function handleNodesChange(changes) {
    selectChanges(changes, 'nodes');
    const structural = changes.filter(change => change.type !== 'select' && !(change.type === 'dimensions' && findNode(change.id)?.data.collapsed));
    if (!structural.length) return;
    const current = latestFlow.current;
    // The last drag event repeats the previous relative position. Fitting
    // may have moved the parent origin since then, so only clear dragging.
    const updates = structural.map(change => {
      if (change.type === 'position' && change.dragging === false && current.nodes.find(node => node.id === change.id)?.dragging) {
        const { position, ...rest } = change; return rest;
      }
      return change;
    });
    const next = applyNodeChanges(updates, current.nodes);
    if (JSON.stringify(next) !== JSON.stringify(current.nodes)) onChange({ ...current, nodes: next });
  }
  function handleEdgesChange(changes) {
    selectChanges(changes, 'edges');
    const structural = changes.filter(change => change.type !== 'select');
    if (structural.length) setEdges(applyEdgeChanges(structural, flow.edges));
  }
  function handleDragStop(_event, dragged, draggedNodes) {
    const current = latestFlow.current;
    onChange(finishFlowDrag(current, (draggedNodes?.length ? draggedNodes : [dragged]).map(node => node.id), dragStartFlow.current || current));
    dragStartFlow.current = null;
  }
  function handleNodeClick(event, node) {
    if (connecting) connectTo(node.id);
    else if (isMultiSelect(event)) setSelected(null);
    else selectNode(node.id);
  }
  function handleEdgeClick(event, edge) {
    if (isMultiSelect(event)) return;
    setSelected(edge.data?.informationId ? { type: 'node', id: edge.data.informationId } : { type: 'edge', id: edge.id });
  }

  const flowTip = !connecting ? '背景ドラッグで移動 · Shift＋ドラッグで範囲選択'
    : connectionSource ? `「${findNode(connectionSource)?.data.label || ''}」からつなぐ先をクリック · Escで中止`
      : '接続元のカードをクリック · Escで中止';

  return <div className="flow-view" tabIndex={0} onKeyDown={handleKeyDown} onPointerDown={event => { if (!event.target.closest(`button,${editableElements}`)) event.currentTarget.focus({ preventScroll: true }); }}>
    <FlowToolbar flow={flow} headings={headings} searchOpen={searchOpen} connecting={connecting} selectionCount={selectionCount} canMoveSelection={canMoveSelection} moveTargets={moveTargets}
      onArrange={() => { onChange(arrangeFlowLeftToRight(flow)); fit(); }}
      onToggleSearch={() => setSearchOpen(value => !value)}
      onConnect={startConnection}
      onMoveSelection={groupId => onChange(moveNodesToGroup(flow, selectedCardIds, groupId))}
      onDeleteSelection={deleteSelection}
      onAdd={add}
      onImportHeadings={importHeadings}
      onUngroup={() => { onChange(ungroupFlow(flow)); fit(); }}/>
    <div className="flow-workspace">
      <div className="flow-canvas" ref={canvasRef}>
        {searchOpen && <FlowSearch flow={flow} headingsById={headingsById} inputRef={searchRef} query={query} onQuery={setQuery} tag={tagFilter} onTag={setTagFilter} onSelect={jumpToNode} onClose={() => setSearchOpen(false)}/>}
        {edgeEditor && <EdgeLabelEditor value={edgeEditor} onChange={setEdgeEditor} onSave={() => { setEdgeLabel(edgeEditor.id, edgeEditor.label); setEdgeEditor(null); }} onClose={() => setEdgeEditor(null)}/>}
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onInit={setInstance}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onNodeDragStart={() => { dragStartFlow.current = latestFlow.current; }}
          onNodeDragStop={handleDragStop}
          isValidConnection={connection => connection.sourceHandle !== 'information' && !isInformation(connection.source) && !isInformation(connection.target)}
          onConnect={connect}
          onConnectEnd={createFromConnection}
          onNodeClick={handleNodeClick}
          onNodeDoubleClick={(_event, node) => { if (!connecting) selectNode(node.id, true); }}
          onEdgeClick={handleEdgeClick}
          onEdgeDoubleClick={editEdge}
          onPaneClick={() => { setEdgeEditor(null); stopConnecting(); clearSelection(); }}
          snapToGrid snapGrid={[FLOW_GRID, FLOW_GRID]}
          zoomOnDoubleClick={false} minZoom={0.15} maxZoom={2} fitView fitViewOptions={{ padding: 0.18, maxZoom: 1 }}
          selectionMode={SelectionMode.Partial} selectionKeyCode="Shift" multiSelectionKeyCode={['Control', 'Meta', 'Shift']} panOnDrag={[0, 1]} deleteKeyCode={null}>
          <Background color="#cbd4c9" gap={FLOW_GRID} size={1}/><Controls showInteractive={false}/>
          <MiniMap pannable zoomable nodeColor={node => node.type === 'sceneGroup' ? '#dbe5d7' : '#a6c2b0'} maskColor="rgba(244,246,240,.65)"/>
        </ReactFlow>
        {!nodes.length && <div className="flow-empty"><Layers size={36}/><h3>シーンがありません</h3><p>シーンを追加し、接続点をドラッグしてつなげます。</p></div>}
        <div className="flow-tip" role="status">{flowTip}</div>
      </div>
      {item && <FlowInspector item={item} isEdge={selected.type === 'edge'} nameRef={nameField}
        flow={flow} headings={headings} linkedHeading={headingsById.get(item.data?.headingId)}
        onRename={label => selected.type === 'node' ? updateNode({ label }) : setEdgeLabel(item.id, label)}
        onRemove={removeItem}
        onClose={clearSelection}
        onUpdate={updateNode}
        onMoveToGroup={groupId => onChange(moveToGroup(flow, item.id, groupId))}
        onWrite={onWrite}
        onAddInformation={addInformation}
        onJump={jumpToNode}
        onNavigate={onNavigate}/>}
    </div>
  </div>;
}
