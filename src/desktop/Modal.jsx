import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function Modal({ title, onClose, children, className = '' }) {
  const ref = useRef();
  useEffect(() => {
    const previous = document.activeElement;
    (ref.current?.querySelector('[data-initial-focus]') || ref.current)?.focus();
    return () => previous?.focus();
  }, []);

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) onClose();
    if (event.key !== 'Tab') return;
    const items = [...ref.current.querySelectorAll('button:not(:disabled),input,select,a[href]')];
    const first = items[0], last = items.at(-1), active = document.activeElement;
    if (event.shiftKey && (active === first || active === ref.current)) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && active === last) { event.preventDefault(); first?.focus(); }
  }

  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <div className={`modal ${className}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} onKeyDown={handleKeyDown}>
      <button className="modal-close icon-button" aria-label="閉じる" onClick={onClose}><X size={20}/></button>
      <h2>{title}</h2>
      {children}
    </div>
  </div>;
}
