import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { useBack } from '../mobile/back.js';

// A dropdown menu button. The list is portalled into .app with fixed positioning so that
// scrolling toolbars and narrow panels cannot clip it, while theme variables still apply.
// onReturn gives focus back to the text after Escape.
export default function Menu({ label, title, children, items, onReturn, disabled, className = '' }) {
  const [place, setPlace] = useState(null);
  const trigger = useRef(null), list = useRef(null);
  const open = !!place;
  const close = () => setPlace(null);
  useBack(open, close);

  function show() {
    const box = trigger.current.getBoundingClientRect();
    const host = trigger.current.closest('.app, .mobile-app') || document.body;
    setPlace({ host, top: box.bottom + 4, left: Math.max(8, Math.min(box.left, window.innerWidth - 236)) });
  }

  useEffect(() => {
    if (!open) return;
    (list.current.querySelector('[aria-checked="true"]') || list.current.querySelector('button'))?.focus();
    const outside = event => { if (!list.current.contains(event.target) && !trigger.current.contains(event.target)) close(); };
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  function keydown(event) {
    if (event.nativeEvent.isComposing) return;
    const buttons = [...list.current.querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (next !== undefined) buttons[(next + buttons.length) % buttons.length].focus();
    else if (event.key === 'Escape') { close(); if (onReturn) onReturn(); else trigger.current.focus(); }
    else if (event.key === 'Tab') { close(); trigger.current.focus(); return; }
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return <>
    <button ref={trigger} type="button" className={`menu-trigger ${className}`} aria-label={label} title={title || label} aria-haspopup="menu" aria-expanded={open} disabled={disabled}
      onMouseDown={event => event.preventDefault()} onClick={() => open ? close() : show()}
      onKeyDown={event => { if (event.key === 'ArrowDown' && !open) { event.preventDefault(); show(); } }}>
      {children}<ChevronDown size={12} aria-hidden="true"/>
    </button>
    {open && createPortal(<div ref={list} className="menu-list" role="menu" aria-label={label} style={{ top: place.top, left: place.left }} onKeyDown={keydown}>
      {items.map(item => <button key={item.label} type="button" role={item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.checked} aria-label={item.label} title={item.title || item.label} tabIndex={-1}
        onMouseDown={event => event.preventDefault()} onClick={() => { close(); item.action(); }}>
        {item.Icon && <item.Icon size={15} aria-hidden="true"/>}<span>{item.text || item.label}</span>
      </button>)}
    </div>, place.host)}
  </>;
}
