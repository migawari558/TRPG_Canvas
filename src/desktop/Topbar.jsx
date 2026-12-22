import React from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Download, LoaderCircle, Settings2 } from 'lucide-react';

const saveLabels = { saved: '保存済み', saving: '保存中…', dirty: '未保存', error: '保存エラー' };

function SaveState({ state }) {
  return <span className={`save-state ${state}`}>
    {state === 'saving' ? <LoaderCircle size={13} className="spin"/> : state === 'error' ? <AlertCircle size={13}/> : <span className="status-dot"/>}
    {saveLabels[state]}
  </span>;
}

export default function Topbar({ doc, onDashboard, busy, saveState, collapsed, onToggleCollapsed, onShowDashboard, onAppearance, onExport }) {
  return <header className="topbar">
    <div className="breadcrumb">
      <button className="breadcrumb-home" disabled={busy} onClick={onShowDashboard}>マイシナリオ</button>
      <span className="crumb-slash">/</span>
      <strong>{onDashboard ? 'ダッシュボード' : doc?.title || '読み込み中…'}</strong>
    </div>
    <div className="topbar-actions">
      {!onDashboard && doc && <button className="top-ui-toggle" title={collapsed ? 'シナリオ情報を表示' : 'シナリオ情報を折りたたむ'} aria-label={collapsed ? '上部UIを表示' : '上部UIを折りたたむ'} aria-expanded={!collapsed} onClick={onToggleCollapsed}>
        {collapsed ? <ChevronDown size={16}/> : <ChevronUp size={16}/>}
        <span>{collapsed ? '情報を表示' : '情報を隠す'}</span>
      </button>}
      <button className="appearance-button" onClick={onAppearance}><Settings2 size={16}/>表示設定</button>
      <SaveState state={saveState}/>
      {!onDashboard && <button className="export-button" disabled={!doc || busy} onClick={onExport}><Download size={15}/>書き出す<ChevronDown size={13}/></button>}
    </div>
  </header>;
}
