import React from 'react';
import { FileText, Network, PanelLeftOpen } from 'lucide-react';
import { isDesktop } from '../api.js';
import { isSceneNode } from '../flow-model.mjs';

export function DocumentHeader({ doc, wordCount, headingCount, onChange }) {
  return <section className="document-header">
    <input className="title-input" aria-label="シナリオタイトル" value={doc.title} placeholder="無題のシナリオ" onChange={event => onChange({ title: event.target.value })}/>
    <div className="document-subline">
      <input className="system-name-input" aria-label="システム名" value={doc.systemName || ''} maxLength={80} placeholder="使用システム…" onChange={event => onChange({ systemName: event.target.value })}/>
      <span>·</span>
      <input className="subtitle-input" aria-label="シナリオの説明" value={doc.subtitle || ''} placeholder="ジャンルや舞台を追加…" onChange={event => onChange({ subtitle: event.target.value })}/>
      <span>{wordCount.toLocaleString()} 文字</span>
      <span>·</span>
      <span>{headingCount} 見出し</span>
    </div>
  </section>;
}

export function ViewTabs({ view, onView, nodeCount, outlineOpen, onOpenOutline, toolbarRef }) {
  return <nav className="view-tabs" aria-label="編集モード">
    <div className="left-mode-controls">
      <div className="outline-switch-slot">
        <button className="outline-switch" hidden={outlineOpen} title="目次を開く" aria-label="目次を開く" aria-expanded={outlineOpen} aria-controls="scenario-outline" onClick={onOpenOutline}><PanelLeftOpen size={18}/>目次</button>
      </div>
      <div className="mode-switch">
        <button className={view === 'editor' ? 'active' : ''} onClick={() => onView('editor')}><FileText size={16}/>本文</button>
        <button className={view === 'flow' ? 'active' : ''} onClick={() => onView('flow')}><Network size={17}/>フロー<span>{nodeCount}</span></button>
      </div>
    </div>
    <div className="format-toolbar-slot" hidden={view !== 'editor'} ref={toolbarRef}/>
  </nav>;
}

export function StatusBar({ view, flow }) {
  const scenes = flow.nodes.filter(isSceneNode).length;
  const information = flow.nodes.filter(node => node.type === 'sceneInfo').length;
  return <footer className="statusbar">
    <span><span className="status-dot"/> {isDesktop ? 'LOCAL' : 'PREVIEW'}</span>
    <span>UTF-8 <span className="footer-separator">/</span> Markdown</span>
    <span className="statusbar-right">
      {view === 'editor' ? 'Ctrl + S で保存' : `${scenes} シーン · ${information} 情報 · ${flow.edges.length} つながり`}
      <span className="footer-separator">|</span>TRPG Canvas
    </span>
  </footer>;
}
