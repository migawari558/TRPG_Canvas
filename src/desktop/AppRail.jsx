import React from 'react';
import { CircleHelp, FolderOpen, Settings2, Upload } from 'lucide-react';
import ScenarioBrandMark from '../ScenarioBrandMark.jsx';

export default function AppRail({ onDashboard, busy, onShowDashboard, onImport, onSettings, onHelp }) {
  return <nav className="app-rail" aria-label="アプリメニュー">
    <button className="brand" aria-label="ダッシュボードへ" title="TRPG Canvas · マイシナリオ" disabled={busy} onClick={onShowDashboard}><ScenarioBrandMark className="brand-mark"/></button>
    <button className={`rail-button ${onDashboard ? 'current' : ''}`} title="シナリオ一覧へ" aria-label="シナリオ一覧へ" aria-current={onDashboard ? 'page' : undefined} disabled={busy} onClick={onShowDashboard}><FolderOpen size={20}/></button>
    <button className="rail-button" title="Markdownを読み込む" aria-label="Markdownを読み込む" disabled={busy} onClick={onImport}><Upload size={19}/></button>
    <div className="rail-spacer"/>
    <button className="rail-button" title="保存・同期" aria-label="保存・同期" onClick={onSettings}><Settings2 size={20}/></button>
    <button className="rail-button" title="使い方" aria-label="使い方" onClick={onHelp}><CircleHelp size={20}/></button>
  </nav>;
}
