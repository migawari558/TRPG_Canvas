import React from 'react';
import { ALargeSmall, AlertCircle, ChevronDown, Download, LoaderCircle, PanelRight } from 'lucide-react';

const saveLabels = { saved: '保存済み', saving: '保存中…', dirty: '未保存', error: '保存エラー' };

function SaveState({ state }) {
  return <span className={`save-state ${state}`}>
    {state === 'saving' ? <LoaderCircle size={13} className="spin"/> : state === 'error' ? <AlertCircle size={13}/> : <span className="status-dot"/>}
    {saveLabels[state]}
  </span>;
}

// The only place the scenario's name and settings are shown and edited.
export default function Topbar({ doc, onDashboard, busy, saveState, panelOpen, onTogglePanel, onChange, onAppearance, onExport }) {
  const open = !onDashboard && !!doc;
  return <header className="topbar">
    <div className="scenario-identity">
      {open && <>
        <input className="title-input" aria-label="シナリオタイトル" value={doc.title} placeholder="無題のシナリオ" onChange={event => onChange({ title: event.target.value })}/>
        <input className="system-name-input" aria-label="システム名" value={doc.systemName || ''} maxLength={80} placeholder="使用システム" onChange={event => onChange({ systemName: event.target.value })}/>
        <input className="subtitle-input" aria-label="シナリオの説明" value={doc.subtitle || ''} placeholder="ジャンルや舞台" onChange={event => onChange({ subtitle: event.target.value })}/>
      </>}
    </div>
    <div className="topbar-actions">
      <SaveState state={saveState}/>
      <button className="appearance-button" title="表示設定" aria-label="表示設定" onClick={onAppearance}><ALargeSmall size={16}/>表示設定</button>
      {!onDashboard && <button className="export-button" disabled={!doc || busy} onClick={onExport}><Download size={15}/>書き出す<ChevronDown size={13}/></button>}
      {open && <button className={`notes-toggle ${panelOpen ? 'open' : ''}`} title="右パネル" aria-label="右パネル" aria-pressed={panelOpen} onClick={onTogglePanel}><PanelRight size={17}/></button>}
    </div>
  </header>;
}
