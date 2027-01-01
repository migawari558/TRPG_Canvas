import React from 'react';
import { PanelLeftOpen } from 'lucide-react';
import { isDesktop } from '../api.js';
import { isSceneNode } from '../flow-model.mjs';
import { normalizeLibrary } from '../library-model.mjs';

// Floats over the top of the manuscript: the outline switch and the formatting toolbar.
export function EditorBar({ outlineOpen, onOpenOutline, toolbarRef }) {
  return <div className="editor-bar">
    <button className="outline-switch" hidden={outlineOpen} title="目次を開く" aria-label="目次を開く" aria-expanded={outlineOpen} aria-controls="scenario-outline" onClick={onOpenOutline}><PanelLeftOpen size={18}/></button>
    <div className="format-toolbar-slot" ref={toolbarRef}/>
  </div>;
}

function viewSummary(view, flow, library) {
  if (view === 'flow') return `${flow.nodes.filter(isSceneNode).length} シーン · ${flow.nodes.filter(node => node.type === 'sceneInfo').length} 情報 · ${flow.edges.length} つながり`;
  if (view === 'relations') return `${normalizeLibrary(library).relations.links.length} 件の関係`;
  return 'Ctrl + S で保存';
}

export function StatusBar({ view, flow, library, wordCount, headingCount }) {
  return <footer className="statusbar">
    <span><span className="status-dot"/> {isDesktop ? 'この端末に保存' : 'ブラウザに保存'}</span>
    <span>{wordCount.toLocaleString()} 文字 · {headingCount} 見出し</span>
    <span className="statusbar-right">{viewSummary(view, flow, library)}</span>
  </footer>;
}
