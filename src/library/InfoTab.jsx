import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Ellipsis, Pencil, Plus, Search } from 'lucide-react';
import { allTags, cleanTitle, displayKind, filterItems, itemKinds, kindLabel, normalizeLibrary, parseTags, removeItem, titleError, upsertItem } from '../library-model.mjs';
import { uid } from '../model.mjs';
import { renameReferences, reveal } from './manuscript.js';

export const groupOf = kind => kind === 'npc' ? 'npc' : 'info';
const groupLabels = { npc: 'NPC', info: '情報' };
// Frames in the manuscript, by who may read them.
const blockGroups = [['blockquote', '共有情報'], ['gmNote', 'GMメモ']];

// An unsaved form survives switching tabs, closing the panel or the app.
function readDraft(key) {
  try { const value = JSON.parse(localStorage.getItem(key)); return value && typeof value.id === 'string' && typeof value.title === 'string' ? value : null; } catch { return null; }
}
function useDraft(key) {
  const [draft, setDraft] = useState(() => readDraft(key));
  useEffect(() => {
    try { if (draft) localStorage.setItem(key, JSON.stringify(draft)); else localStorage.removeItem(key); } catch {}
  }, [draft, key]);
  return [draft, setDraft];
}

const composing = event => event.nativeEvent.isComposing || event.keyCode === 229;

function ItemForm({ draft, setDraft, error, onSave }) {
  const field = name => ({ value: draft[name], onChange: event => setDraft({ ...draft, [name]: event.target.value }) });
  return <form className="item-form" aria-label="情報の編集" onSubmit={event => { event.preventDefault(); onSave(); }}
    onKeyDown={event => {
      if (composing(event)) { if (event.key === 'Enter') event.preventDefault(); return; }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setDraft(null); }
    }}>
    <input autoFocus aria-label="名前" placeholder="名前" maxLength={120} {...field('title')}/>
    <select aria-label="種類" {...field('kind')}>{itemKinds.map(([id, label]) => <option key={id} value={id}>{label}</option>)}{draft.kind !== displayKind(draft.kind) && <option value={draft.kind}>情報（そのまま）</option>}</select>
    <textarea aria-label="内容" placeholder="内容" rows={5} {...field('body')}/>
    <input aria-label="タグ" placeholder="タグ（読点かカンマで区切る）" {...field('tags')}/>
    {error && <p role="alert">{error}</p>}
    <div><button type="submit" className="panel-primary">保存</button><button type="button" onClick={() => setDraft(null)}>やめる</button></div>
  </form>;
}

function Item({ item, meta, lines, busy, onEdit, onDelete }) {
  const [expanded, setExpanded] = useState(false), [long, setLong] = useState(false), [menu, setMenu] = useState(null);
  const body = useRef(null), more = useRef(null);
  useLayoutEffect(() => {
    const element = body.current;
    if (!element || expanded) return;
    const measure = () => setLong(element.scrollHeight > element.clientHeight + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(element); measure();
    return () => observer.disconnect();
  }, [item.body, expanded]);
  const title = item.title || '名前なし';
  function closeMenu() { setMenu(null); more.current?.focus(); }
  return <li className="item" data-item={item.id}>
    <div className="item-head">
      <span className="panel-title" tabIndex={-1}>{title}</span>
      <button type="button" className="item-icon" aria-label={`編集: ${title}`} title="編集" disabled={busy} onClick={onEdit}><Pencil size={14}/></button>
      <span className="item-more" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.contains(document.activeElement)) setMenu(null); }} onKeyDown={event => { if (event.key === 'Escape' && menu) { event.stopPropagation(); closeMenu(); } }}>
        <button ref={more} type="button" className="item-icon" aria-label={`その他: ${title}`} title="その他" aria-expanded={!!menu} onClick={() => setMenu(menu ? null : 'list')}><Ellipsis size={14}/></button>
        {menu === 'list' && <span className="item-menu"><button type="button" autoFocus aria-label={`削除: ${title}`} onClick={() => setMenu('confirm')}>削除</button></span>}
        {menu === 'confirm' && <span className="item-menu" role="group" aria-label="削除の確認"><small>削除しますか？{lines > 0 && ` 相関図の線${lines}本も消えます`}</small>
          <button type="button" autoFocus onClick={closeMenu}>やめる</button>
          <button type="button" className="panel-danger" onClick={onDelete}>削除する</button>
        </span>}
      </span>
    </div>
    {meta.length > 0 && <small className="item-meta">{meta.map(value => <span key={value}>{value}</span>)}</small>}
    {item.body && <p ref={body} className={`item-body${expanded ? ' open' : ''}`}>{item.body}</p>}
    {(long || expanded) && <button type="button" className="item-expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? '閉じる' : 'もっと見る'}</button>}
  </li>;
}

// The NPC and 情報 tabs: the same list, split by kind.
export default function InfoTab({ group, doc, editor, manuscript, openItem, onItemShown, onOpenItem, onChange, onShowEditor }) {
  const library = normalizeLibrary(doc.library);
  const own = library.items.filter(item => groupOf(item.kind) === group);
  const [draft, setDraft] = useDraft(`trpg-library-draft-${doc.id}-${group}`);
  const [query, setQuery] = useState(''), [searching, setSearching] = useState(false), [kind, setKind] = useState('all'), [tags, setTags] = useState([]);
  const [error, setError] = useState('');
  const list = useRef(null), searchButton = useRef(null);
  const label = groupLabels[group];
  const usedKinds = itemKinds.filter(([id]) => own.some(item => displayKind(item.kind) === id));
  const tagList = allTags({ items: own });
  const activeTags = tags.filter(tag => tagList.includes(tag));
  const activeKind = usedKinds.length > 1 && usedKinds.some(([id]) => id === kind) ? kind : 'all';
  const items = filterItems(own, { kind: activeKind, query, tags: activeTags });

  useEffect(() => {
    if (!openItem || !own.some(item => item.id === openItem.id)) return;
    setQuery(''); setSearching(false); setKind('all'); setTags([]);
    const frame = requestAnimationFrame(() => {
      const row = list.current?.querySelector(`[data-item="${CSS.escape(openItem.id)}"]`);
      if (row) {
        row.scrollIntoView({ block: 'nearest' });
        row.querySelector('.panel-title').focus({ preventScroll: true });
        row.animate([{ backgroundColor: 'var(--theme-soft)' }, { backgroundColor: 'var(--theme-soft)', offset: .6 }, { backgroundColor: 'transparent' }], { duration: 1400 });
      }
      onItemShown?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [openItem]);

  function edit(item) {
    setError('');
    setDraft(item ? { id: item.id, kind: item.kind, title: item.title, body: item.body, tags: item.tags.join('、') }
      : { id: uid(), kind: group === 'npc' ? 'npc' : activeKind === 'all' ? 'info' : activeKind, title: cleanTitle(query), body: '', tags: '' });
  }
  function save() {
    const title = cleanTitle(draft.title);
    const problem = titleError(library, draft.id, draft.title);
    if (problem) { setError(problem); return; }
    const previous = library.items.find(item => item.id === draft.id);
    onChange({ library: upsertItem(library, { id: draft.id, kind: draft.kind, title, body: draft.body, tags: parseTags(draft.tags) }) });
    const shared = previous && library.items.some(item => item.id !== draft.id && item.title === previous.title);
    if (editor && previous && previous.title && previous.title !== title && !shared) renameReferences(editor, previous.title, title, previous.kind === 'npc');
    setDraft(null); setError('');
    // A changed kind may have moved the item to the other tab.
    if (groupOf(draft.kind) !== group) onOpenItem(draft.id);
  }
  function jump(block) {
    onShowEditor();
    requestAnimationFrame(() => {
      if (editor.isDestroyed || !editor.state.doc.nodeAt(block.pos)) return;
      reveal(editor, block.pos, Math.min(block.pos + 2, editor.state.doc.content.size));
    });
  }
  function closeSearch() { setSearching(false); setQuery(''); }
  const form = <ItemForm draft={draft} setDraft={value => { setError(''); setDraft(value); }} error={error} onSave={save}/>;
  const editingListed = draft && items.some(item => item.id === draft.id);

  return <div className="info-tab" ref={list}>
    <div className="info-bar">
      <button type="button" className="info-add" disabled={!!draft} onClick={() => edit(null)}><Plus size={14}/>{label}を追加</button>
      {own.length > 0 && <button ref={searchButton} type="button" className="item-icon" aria-label={`${label}の検索欄`} title="検索" aria-expanded={searching} onClick={() => searching ? closeSearch() : setSearching(true)}><Search size={14}/></button>}
    </div>
    {searching && <input type="search" autoFocus className="info-search" aria-label={`${label}を検索`} placeholder="検索" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape' && !composing(event)) { event.preventDefault(); closeSearch(); searchButton.current?.focus(); } }}/>}
    {usedKinds.length > 1 && <div className="info-filter" role="group" aria-label="種類で絞り込む">{[['all', 'すべて'], ...usedKinds].map(([id, name]) => <button key={id} type="button" aria-pressed={activeKind === id} onClick={() => setKind(id)}>{name}</button>)}</div>}
    {tagList.length > 0 && <div className="info-filter" role="group" aria-label="タグで絞り込む">{tagList.map(tag => <button key={tag} type="button" aria-pressed={activeTags.includes(tag)} onClick={() => setTags(activeTags.includes(tag) ? activeTags.filter(value => value !== tag) : [...activeTags, tag])}>#{tag}</button>)}</div>}
    {draft && !editingListed && form}
    <ul className="panel-list" aria-label={`登録した${label}`}>{items.map(item => draft?.id === item.id ? <li key={item.id}>{form}</li>
      : <Item key={item.id} item={item} lines={library.relations.links.filter(link => link.source === item.id || link.target === item.id).length} busy={!!draft} onEdit={() => edit(item)} onDelete={() => onChange({ library: removeItem(library, item.id) })}
        meta={[...(usedKinds.length > 1 ? [kindLabel(item.kind)] : []), ...item.tags.map(tag => `#${tag}`), ...(manuscript.names.has(item.title) || (item.kind === 'npc' && item.title && manuscript.mentions(item.title)) ? [] : ['本文に未登場'])]}/>)}</ul>
    {!own.length && !draft && <p className="panel-empty">登録すると、本文で<kbd>@</kbd>を押して参照できます。</p>}
    {!!own.length && !items.length && <p className="panel-empty" role="status">一致する{label}はありません。</p>}
    {group === 'info' && blockGroups.map(([type, name]) => {
      const blocks = manuscript.blocks.filter(block => block.type === type);
      return blocks.length > 0 && <details key={type} className="info-blocks-list" data-blocks={type}><summary>本文の{name}<span>{blocks.length}</span></summary>
        <ul className="panel-list" aria-label={`本文の${name}`}>{blocks.map(block => <li key={block.pos} className="panel-row"><button type="button" className="panel-row-main" onClick={() => jump(block)}>
          <span className="panel-title">{block.excerpt || '（空の枠）'}</span>
          {block.heading && <small>{block.heading}</small>}
        </button></li>)}</ul>
      </details>;
    })}
  </div>;
}
