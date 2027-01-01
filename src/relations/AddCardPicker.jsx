import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { filterItems, kindLabel } from '../library-model.mjs';
import { useBack } from '../mobile/back.js';

// `items` are the information and data entries that are not on the map yet.
export default function AddCardPicker({ items, onPick }) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState('');
  const root = useRef(null), toggle = useRef(null);
  const shown = filterItems(items, { query });
  const close = () => { setOpen(false); setQuery(''); };
  useBack(open, close);

  useEffect(() => {
    if (!open) return;
    root.current.querySelector('input, [data-pick]')?.focus();
    const outside = event => { if (!root.current.contains(event.target)) close(); };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open]);

  return <div className="relation-picker" ref={root} onKeyDown={event => {
    event.stopPropagation();
    if (event.key === 'Escape' && open && !event.nativeEvent.isComposing) { close(); toggle.current.focus(); }
  }}>
    <button type="button" ref={toggle} aria-expanded={open} onClick={() => open ? close() : setOpen(true)}><Plus size={15}/>カードを追加</button>
    {open && <div className="relation-picker-list" role="group" aria-label="追加するカード">
      {items.length > 8 && <input aria-label="カードを検索" placeholder="検索" value={query} onChange={event => setQuery(event.target.value)}/>}
      {shown.map(item => <button key={item.id} type="button" data-pick={item.id} onClick={() => { close(); onPick(item.id); }}>
        <span>{item.title || '名前なし'}</span><small>{kindLabel(item.kind)}</small>
      </button>)}
      {!shown.length && <p>{items.length ? '見つかりません' : '追加できる情報・データはありません'}</p>}
    </div>}
  </div>;
}
