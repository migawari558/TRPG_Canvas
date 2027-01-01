import React from 'react';
import { CircleHelp, FileText, Network, Settings, Upload, Users } from 'lucide-react';
import ScenarioBrandMark from '../ScenarioBrandMark.jsx';

const views = [['editor', '本文', FileText], ['flow', 'プロット', Network], ['relations', '相関図', Users]];

// `view` is undefined while no scenario is open, which hides the view icons.
export default function AppRail({ view, onView, onDashboard, busy, onShowDashboard, onImport, onSettings, onHelp }) {
  return <nav className="app-rail" aria-label="アプリメニュー">
    <button className={`brand ${onDashboard ? 'current' : ''}`} aria-label="マイシナリオ" title="マイシナリオ" aria-current={onDashboard ? 'page' : undefined} disabled={busy} onClick={onShowDashboard}><ScenarioBrandMark className="brand-mark"/></button>
    {view && <>
      {views.map(([id, name, Icon]) => <button key={id} type="button" data-view={id} className={`rail-button ${view === id ? 'current' : ''}`} title={name} aria-label={name} aria-current={view === id ? 'page' : undefined} onClick={() => onView(id)}><Icon size={17}/></button>)}
      <span className="rail-separator"/>
    </>}
    <button className="rail-button" title="Markdownを読み込む" aria-label="Markdownを読み込む" disabled={busy} onClick={onImport}><Upload size={17}/></button>
    <div className="rail-spacer"/>
    <button className="rail-button" title="保存・同期" aria-label="保存・同期" onClick={onSettings}><Settings size={17}/></button>
    <button className="rail-button" title="使い方" aria-label="使い方" onClick={onHelp}><CircleHelp size={17}/></button>
  </nav>;
}
