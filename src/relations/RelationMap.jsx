import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { applyNodeChanges, ConnectionMode, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import '../relations.css';
import { Maximize, Spline, Undo2, UserPlus, X } from 'lucide-react';
import Sheet from '../mobile/Sheet.jsx';
import { useBack } from '../mobile/back.js';
import { normalizeLibrary, titleError } from '../library-model.mjs';
import { uid } from '../model.mjs';
import * as model from './relations-model.mjs';
import AddCardPicker from './AddCardPicker.jsx';
import { edgeTypes, LinkEditor, nodeTypes } from './RelationElements.jsx';

const { CARD } = model;
const editable = 'input,textarea,select,[contenteditable="true"]';
// Cards have a fixed size, so the canvas is told where the connection points are instead of measuring them.
const handle = (position, x, y) => ({ id: position, position, type: 'source', x: x - 4.5, y: y - 4.5, width: 9, height: 9 });
const handles = [handle('top', CARD.width / 2, 0), handle('right', CARD.width, CARD.height / 2), handle('bottom', CARD.width / 2, CARD.height), handle('left', 0, CARD.height / 2)];

// `touch` (phone): lines are drawn by tapping two cards, names are typed in a sheet and
// every change can be undone from the toolbar.
export default function RelationMap({ library, onChange, onOpenItem, touch }) {
  const current = useMemo(() => normalizeLibrary(library), [library]);
  const latest = useRef(current);
  latest.current = current;
  const root = useRef(null), canvas = useRef(null);
  const [instance, setInstance] = useState(null);
  const [nodes, setNodes] = useState([]);
  const [naming, setNaming] = useState(null), namingRef = useRef(null);
  const [editor, setEditorState] = useState(null), editorRef = useRef(null);
  const [undo, setUndo] = useState(null);
  const [linking, setLinking] = useState(null); // { from } while a line is being drawn
  const [picked, setPicked] = useState(null);
  const history = useRef([]), expected = useRef(null), [steps, setSteps] = useState(0);
  const setEditor = value => { editorRef.current = value; setEditorState(value); };
  const setDraftName = value => { namingRef.current = value; setNaming(value); };

  const cards = useMemo(() => model.mapCards(current), [current]);
  const byId = useMemo(() => new Map(cards.map(card => [card.item.id, card])), [cards]);
  const links = current.relations.links.filter(link => byId.has(link.source) && byId.has(link.target) && link.source !== link.target);
  const name = id => byId.get(id)?.item.title || '名前なし';
  const namesOf = link => `${name(link.source)} → ${name(link.target)}`;

  // A change made elsewhere must not be rolled back by this map's undo.
  useEffect(() => {
    if (expected.current !== null && JSON.stringify(current) !== expected.current) { history.current = []; setSteps(0); expected.current = null; }
  }, [current]);

  function commit(next, removal = null) {
    if (touch) {
      history.current = [...history.current.slice(-49), latest.current];
      expected.current = JSON.stringify(normalizeLibrary(next));
      setSteps(history.current.length);
    }
    latest.current = next;
    setUndo(removal);
    onChange(next);
  }

  // The canvas keeps its own selection and measurements; only positions are ever saved.
  useLayoutEffect(() => {
    setNodes(previous => {
      const old = new Map(previous.map(node => [node.id, node]));
      const node = (item, position, data) => ({
        ...old.get(item.id), id: item.id, type: 'relationCard', position, data,
        initialWidth: CARD.width, initialHeight: CARD.height, handles, draggable: true, ariaLabel: item.title || '名前なし'
      });
      const list = cards.map(card => node(card.item, card.position, { item: card.item }));
      if (naming && !touch) list.push({
        ...node({ id: naming.id, title: '新しいNPC' }, naming.position, {
          item: { id: naming.id, kind: 'npc', title: '', body: '' },
          naming: { value: naming.value, error: naming.error, change: value => setDraftName({ ...namingRef.current, value, error: '' }), finish: finishNaming }
        }), draggable: false
      });
      return list;
    });
  }, [cards, naming]);

  function finishNaming(keep, refocus) {
    const draft = namingRef.current;
    if (!draft) return;
    // A name that is already taken stays in the field, with the reason.
    const error = keep && draft.value.trim() ? titleError(latest.current, draft.id, draft.value) : '';
    if (error) { setDraftName({ ...draft, error }); return; }
    setDraftName(null);
    if (keep && draft.value.trim()) commit(model.addNpc(latest.current, { id: draft.id, title: draft.value }, draft.position));
    if (refocus) root.current.focus({ preventScroll: true });
  }

  function placeNearCenter() {
    const box = canvas.current.getBoundingClientRect();
    const center = instance.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    const spot = model.freeSpot(latest.current, { x: center.x - CARD.width / 2, y: center.y - CARD.height / 2 });
    const screen = instance.flowToScreenPosition(spot), zoom = instance.getZoom();
    if (screen.x < box.left || screen.y < box.top || screen.x + CARD.width * zoom > box.right || screen.y + CARD.height * zoom > box.bottom) {
      instance.setCenter(spot.x + CARD.width / 2, spot.y + CARD.height / 2, { zoom });
    }
    return spot;
  }

  function addNpc() {
    if (!instance) return;
    setLinking(null);
    if (namingRef.current) { canvas.current.querySelector('.relation-name-input')?.focus(); return; }
    finishEditor(true);
    setDraftName({ id: uid(), value: '', position: placeNearCenter() });
  }

  function openEditor(id, fresh = false) {
    finishEditor(true);
    const map = latest.current;
    const link = map.relations.links.find(entry => entry.id === id);
    if (!link) return;
    const places = new Map(model.mapCards(map).map(card => [card.item.id, card.position]));
    const slot = model.linkSlots(map.relations.links).get(id);
    const { label } = model.linkGeometry(link, places.get(link.source), places.get(link.target), slot);
    const box = canvas.current.getBoundingClientRect(), screen = instance.flowToScreenPosition(label);
    const clamp = (value, limit) => Math.max(8, Math.min(value, limit));
    setEditor({ id, fresh, draft: link.label || '', x: clamp(screen.x - box.left - 125, box.width - 260), y: clamp(screen.y - box.top + 16, box.height - 130) });
  }

  // Ctrl+S, closing and switching save what is still being typed, but never half a conversion.
  const composingNow = useRef(false);
  const flushDrafts = useRef(null);
  flushDrafts.current = () => {
    if (composingNow.current) return;
    finishNaming(true);
    const open = editorRef.current;
    const link = open && latest.current.relations.links.find(entry => entry.id === open.id);
    if (link && open.draft.trim() !== (link.label || '')) commit(model.setLinkLabel(latest.current, open.id, open.draft));
  };
  useEffect(() => {
    const flush = () => flushDrafts.current();
    window.addEventListener('trpg-flush-drafts', flush);
    return () => window.removeEventListener('trpg-flush-drafts', flush);
  }, []);

  function finishEditor(keep, refocus) {
    const open = editorRef.current;
    if (!open) return;
    setEditor(null);
    const link = latest.current.relations.links.find(entry => entry.id === open.id);
    if (keep && link && open.draft.trim() !== (link.label || '')) commit(model.setLinkLabel(latest.current, open.id, open.draft));
    if (refocus) root.current.focus({ preventScroll: true });
  }

  function reverse() {
    const open = editorRef.current;
    commit(model.reverseLink(model.setLinkLabel(latest.current, open.id, open.draft), open.id));
  }

  function deleteLink() {
    const open = editorRef.current;
    setEditor(null);
    const result = model.removeLink(latest.current, open.id);
    if (result) commit(result.library, { message: '線を削除しました', removed: result.removed });
    root.current.focus({ preventScroll: true });
  }

  function takeOff(id) {
    const result = model.removeFromMap(latest.current, id);
    if (!result) {
      if (latest.current.items.some(item => item.id === id && item.kind === 'npc')) setUndo({ message: 'NPCは右パネルから削除します' });
      return;
    }
    finishEditor(false);
    commit(result.library, { message: 'カードを図から外しました', removed: result.removed });
    root.current.focus({ preventScroll: true });
  }

  function undoRemoval() {
    if (!undo?.removed) return;
    commit(model.restore(latest.current, undo.removed));
    root.current.focus({ preventScroll: true });
  }

  function stepBack() {
    const previous = history.current.pop();
    if (!previous) return;
    finishEditor(false); setUndo(null); setPicked(null);
    latest.current = previous;
    expected.current = JSON.stringify(normalizeLibrary(previous));
    setSteps(history.current.length);
    onChange(previous);
  }

  function pickCard(id) {
    finishEditor(true); finishNaming(true);
    if (!linking) { setPicked(id); return; }
    if (!linking.from || linking.from === id) { setLinking({ from: id }); return; }
    setLinking(null);
    connect(linking.from, id);
  }

  useBack(touch && !!linking, () => setLinking(null));
  useBack(touch && !!editor, () => finishEditor(true));

  function connect(source, target) {
    const result = model.addLink(latest.current, source, target, uid());
    if (!result) return;
    commit(result.library);
    openEditor(result.id, true);
  }

  // Dropping a line anywhere on a card counts, not only on its four points.
  function connectEnd(event, state) {
    if (state.isValid || !state.fromNode) return;
    const point = event.changedTouches?.[0] || event;
    const target = document.elementFromPoint(point.clientX, point.clientY)?.closest('.react-flow__node');
    if (target) connect(state.fromNode.id, target.getAttribute('data-id'));
  }

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing || event.repeat || event.target.closest(editable)) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && undo?.removed) { event.preventDefault(); event.stopPropagation(); undoRemoval(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const card = event.target.closest('.react-flow__node'), line = event.target.closest('.react-flow__edge');
    if (event.key === 'Enter' && card) onOpenItem(card.getAttribute('data-id'));
    else if (event.key === 'Enter' && line) openEditor(line.getAttribute('data-id'), true);
    else if (event.key === 'Delete' || event.key === 'Backspace') {
      const selected = nodes.find(node => node.selected)?.id;
      if (editorRef.current) deleteLink();
      else if (line) {
        const result = model.removeLink(latest.current, line.getAttribute('data-id'));
        if (result) commit(result.library, { message: '線を削除しました', removed: result.removed });
        root.current.focus({ preventScroll: true });
      } else if (card || selected) takeOff(card?.getAttribute('data-id') || selected);
    } else return;
    event.preventDefault(); event.stopPropagation();
  }

  const slots = model.linkSlots(links);
  const edges = links.map(link => ({
    id: link.id, source: link.source, target: link.target, type: 'relationLink', ariaLabel: `${namesOf(link)} ${link.label || ''}`,
    data: { link, slot: slots.get(link.id), names: namesOf(link), active: editor?.id === link.id, open: openEditor }
  }));
  const editing = editor && links.find(link => link.id === editor.id);
  const addable = current.items.filter(item => item.kind !== 'npc' && !byId.has(item.id));
  const pressPane = () => { if (undo && !undo.removed) setUndo(null); finishEditor(true); finishNaming(true); };

  useEffect(() => { if (editor && !editing) setEditor(null); }, [editor, editing]);

  return <div className="relation-map" ref={root} tabIndex={-1} onKeyDown={handleKeyDown}
    onCompositionStart={() => { composingNow.current = true; }} onCompositionEnd={() => { composingNow.current = false; }}>
    <div className="relation-toolbar" role="toolbar" aria-label="相関図">
      <button type="button" onClick={addNpc}><UserPlus size={15}/>NPCを追加</button>
      <AddCardPicker items={addable} onPick={id => { if (instance) commit(model.addToMap(latest.current, id, placeNearCenter())); }}/>
      {touch && <>
        <button type="button" aria-pressed={!!linking} onClick={() => { finishEditor(true); setPicked(null); setLinking(linking ? null : { from: null }); }}><Spline size={15}/>線を引く</button>
        <button type="button" aria-label="元に戻す（相関図）" title="元に戻す" disabled={!steps} onClick={stepBack}><Undo2 size={15}/></button>
      </>}
      <button type="button" aria-label={touch ? '全体を表示' : undefined} onClick={() => instance?.fitView({ padding: 0.15, maxZoom: 1 })}><Maximize size={15}/>{!touch && '全体を表示'}</button>
    </div>
    {touch && linking && <div className="relation-hint" role="status"><span>{linking.from ? `「${name(linking.from)}」からどのカードへ？` : '線を始めるカードをタップ'}</span><button type="button" onClick={() => setLinking(null)}>やめる</button></div>}
    <div className="relation-canvas" ref={canvas}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} onInit={setInstance}
        onNodesChange={changes => setNodes(previous => applyNodeChanges(changes, previous))}
        onNodeDragStart={() => { pressPane(); setPicked(null); }}
        onNodeDragStop={(_event, dragged, draggedNodes) => {
          const moved = (draggedNodes?.length ? draggedNodes : [dragged]).filter(node => {
            const card = byId.get(node.id);
            return card && (Math.round(node.position.x) !== card.position.x || Math.round(node.position.y) !== card.position.y);
          });
          if (moved.length) commit(model.moveCards(latest.current, Object.fromEntries(moved.map(node => [node.id, node.position]))));
        }}
        onConnect={({ source, target }) => connect(source, target)}
        onConnectStart={pressPane}
        onConnectEnd={connectEnd}
        isValidConnection={({ source, target }) => source !== target}
        onNodeClick={(_event, node) => { pressPane(); if (touch) pickCard(node.id); }}
        onNodeDoubleClick={(_event, node) => { if (!node.data.naming) onOpenItem(node.id); }}
        onEdgeClick={(_event, edge) => openEditor(edge.id)}
        onPaneClick={() => { pressPane(); setPicked(null); }}
        nodesConnectable={!touch}
        connectionMode={ConnectionMode.Loose} connectionRadius={24} nodeDragThreshold={touch ? 8 : 3}
        zoomOnDoubleClick={false} minZoom={0.2} maxZoom={2} fitView fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
        deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null} disableKeyboardA11y/>
      {!cards.length && !naming && <p className="relation-empty">{touch ? '「NPCを追加」で人物を置き、「線を引く」で2枚のカードを順にタップして関係をつなぎます。' : '「NPCを追加」で人物を置き、カードの端からドラッグして関係をつなぎます。'}</p>}
      {touch && picked && !linking && !editor && byId.has(picked) && <div className="relation-selected" role="group" aria-label="選んだカード">
        <strong>{name(picked)}</strong>
        <button type="button" onClick={() => onOpenItem(picked)}>開く</button>
        <button type="button" onClick={() => { setLinking({ from: picked }); setPicked(null); }}>線を引く</button>
        {byId.get(picked).item.kind !== 'npc' && <button type="button" onClick={() => { takeOff(picked); setPicked(null); }}>図から外す</button>}
        <button type="button" aria-label="選択を閉じる" onClick={() => setPicked(null)}><X size={16}/></button>
      </div>}
      {editor && editing && <LinkEditor key={editor.id} editor={editor} names={namesOf(editing)}
        onDraft={draft => setEditor({ ...editorRef.current, draft })} onFinish={finishEditor} onReverse={reverse} onDelete={deleteLink} touch={touch}/>}
      {undo && <div className="relation-undo" role="status"><span>{undo.message}</span>{undo.removed && <button type="button" onClick={undoRemoval}>元に戻す</button>}</div>}
    </div>
    {touch && naming && <Sheet title="NPCを追加" closeLabel="NPCの追加を閉じる" host={root.current?.closest('.mobile-app')} onClose={() => finishNaming(false)}>
      <form onSubmit={event => { event.preventDefault(); finishNaming(true); }}>
        <input className="mobile-field" aria-label="NPCの名前" placeholder="名前を入力" autoFocus maxLength={120} value={naming.value} onChange={event => setDraftName({ ...namingRef.current, value: event.target.value, error: '' })}/>
        {naming.error && <p role="alert">{naming.error}</p>}
        <div className="mobile-sheet-actions"><span/><button type="button" onClick={() => finishNaming(false)}>キャンセル</button><button type="submit" className="mobile-primary">追加</button></div>
      </form>
    </Sheet>}
  </div>;
}
