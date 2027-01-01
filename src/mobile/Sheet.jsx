import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBack } from './back.js';

// The one shape for sheets: from the bottom on phones, from the side on tablets.
// `onClose` also runs for the backdrop, Android's Back button and Esc.
export default function Sheet({ title, label = title, closeLabel = `${label}を閉じる`, onClose, className = '', children, host }) {
  useBack(true, onClose);
  const sheet = <div className="mobile-drawer-shade" onClick={onClose}>
    <aside className={`mobile-drawer mobile-sheet ${className}`} role="dialog" aria-modal="true" aria-label={label} onClick={event => event.stopPropagation()}>
      <header className="mobile-sheet-title"><h1>{title}</h1><button type="button" className="mobile-drawer-close" aria-label={closeLabel} onClick={onClose}><X size={20}/></button></header>
      <div className="mobile-panel">{children}</div>
    </aside>
  </div>;
  return host ? createPortal(sheet, host) : sheet;
}
