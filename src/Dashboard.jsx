import React, { useState } from 'react';
import { Search, Plus, Upload, FileText, RefreshCw, FolderOpen, Trash2 } from 'lucide-react';
import WritingCalendar from './typing/WritingCalendar.jsx';

const updatedDate = value => value ? new Date(value).toLocaleDateString('ja-JP', { year: 'numeric', month: 'short', day: 'numeric' }) : '日時不明';

export default function Dashboard({ documents, workspace, busy, onOpen, onCreate, onImport, onRefresh, onDelete }) {
  const [query, setQuery] = useState(''), [sort, setSort] = useState('updated');
  const filtered = documents.filter(doc => `${doc.title} ${doc.systemName || ''} ${doc.subtitle || ''}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
    .sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title, 'ja') : (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const totalCharacters = documents.reduce((total, doc) => total + (doc.characterCount || 0), 0);
  return <section className="dashboard" aria-label="マイシナリオ">
    <div className="dashboard-heading"><div><h1>マイシナリオ</h1><div className="dashboard-summary"><span><strong>{documents.length}</strong> シナリオ</span><span><strong>{totalCharacters.toLocaleString()}</strong> 文字</span></div></div><div className="dashboard-actions"><button disabled={busy} onClick={onImport}><Upload size={16}/>読み込む</button><button className="primary-button" disabled={busy} onClick={onCreate}><Plus size={17}/>新しいシナリオ</button></div></div>
    <WritingCalendar/>
    <div className="dashboard-tools"><div className="search"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="シナリオを検索" aria-label="ダッシュボードのシナリオ検索"/></div><select aria-label="一覧の並び順" value={sort} onChange={event => setSort(event.target.value)}><option value="updated">更新が新しい順</option><option value="title">タイトル順</option></select><button className="icon-button" aria-label="ダッシュボードの一覧を更新" title="保存先から一覧を再取得" disabled={busy} onClick={onRefresh}><RefreshCw size={18}/></button></div>
    <div className="scenario-grid">{filtered.map(doc => {
      const title = doc.title || '無題のシナリオ';
      return <div className="scenario-card-wrap" key={doc.id}><button className="scenario-card" disabled={busy} onClick={() => onOpen(doc.id)}>
        <h2 title={title}>{title}</h2>
        <p className="card-line">{doc.systemName && <span className="card-system-name">{doc.systemName}</span>}{doc.systemName && doc.subtitle && ' · '}{doc.subtitle}</p>
        <span className="card-meta"><span>{(doc.characterCount || 0).toLocaleString()} 文字</span><span className="card-date">{updatedDate(doc.updatedAt)} 更新</span></span>
      </button><button className="scenario-delete icon-button" aria-label={`${doc.title}を削除`} title="シナリオを削除" disabled={busy} onClick={() => onDelete(doc.id)}><Trash2 size={15}/></button></div>;
    })}</div>
    {!filtered.length && <div className="dashboard-empty"><FileText size={32}/><h2>{query ? '一致するシナリオがありません' : 'シナリオがありません'}</h2><p>{query ? '検索する言葉を変えてみてください。' : '新規作成、またはMarkdownの読み込みから始められます。'}</p></div>}
    <div className="dashboard-folder"><FolderOpen size={16}/><span>{workspace}</span></div>
  </section>;
}
