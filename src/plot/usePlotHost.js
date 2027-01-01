import { useCallback, useEffect, useRef, useState } from 'react';
import { acceptsChange } from './plot-sync.mjs';

const bridge = globalThis.window?.canvas?.plot;
const FLUSH_TIMEOUT = 3000;

// Main window side of the separate plot window. The plot window never saves:
// its edits land here and go through the usual save queue.
export function usePlotHost({ doc, docRef, generation, active, saveState, appearance, updateDoc, onSave, onReturn }) {
  const [open, setOpen] = useState(false), [releases, setReleases] = useState(0);
  const nonce = useRef(Math.random().toString(36).slice(2));
  const isOpen = useRef(false), sent = useRef({ docId: null, session: null }), known = useRef(null), ack = useRef(0);
  const holds = useRef(0), waiting = useRef(new Map()), requests = useRef(0);
  const latest = useRef(null);
  latest.current = { doc, generation, active, saveState, appearance, updateDoc, onSave, onReturn };

  const sendState = useCallback(full => {
    const { doc, generation, active, saveState, appearance } = latest.current;
    if (!active || !doc) {
      sent.current = { docId: null, session: null };
      bridge.send({ type: 'state', docId: null, appearance });
      return;
    }
    const session = `${nonce.current}:${generation}`;
    if (session !== sent.current.session) { ack.current = 0; known.current = null; }
    // The ref is never behind, unlike rendered state, so an edit is not undone by an echo.
    const flow = docRef.current?.id === doc.id ? docRef.current.flow : doc.flow;
    const message = { type: 'state', docId: doc.id, session, title: doc.title, appearance, saveState, ack: ack.current };
    // The plot already has the cards it sent itself; sending them back would interrupt a drag or IME input.
    if (full || known.current !== flow) message.flow = flow;
    known.current = flow;
    sent.current = { docId: doc.id, session };
    bridge.send(message);
  }, [docRef]);

  useEffect(() => {
    if (!bridge) return;
    const settle = id => { waiting.current.get(id)?.(); waiting.current.delete(id); };
    const remove = bridge.onMessage(message => {
      if (message.type === 'status') {
        isOpen.current = message.open; setOpen(message.open);
        if (!message.open) {
          sent.current = { docId: null, session: null };
          [...waiting.current.keys()].forEach(settle);
        }
      } else if (message.type === 'ready') {
        isOpen.current = true; ack.current = 0; sendState(true);
      } else if (message.type === 'change') {
        if (!acceptsChange(sent.current, docRef.current?.id, message)) return;
        ack.current = message.seq; known.current = message.flow;
        latest.current.updateDoc({ flow: message.flow });
      } else if (message.type === 'save') latest.current.onSave();
      else if (message.type === 'returned') latest.current.onReturn();
      else if (message.type === 'flushed') settle(message.id);
    });
    bridge.send({ type: 'status' });
    return remove;
  }, [docRef, sendState]);

  useEffect(() => { if (open) sendState(false); }, [open, active, doc?.id, doc?.title, doc?.flow, generation, saveState, appearance, sendState]);
  // Runs after the effect above, so the plot window is unlocked with the new scenario already in it.
  useEffect(() => { if (releases) bridge?.send({ type: 'release' }); }, [releases]);

  // Resolves once every edit made in the plot window has arrived here.
  const flush = useCallback((hold = false) => {
    if (!bridge || !isOpen.current) return Promise.resolve();
    const id = ++requests.current;
    return new Promise(resolve => {
      const timer = setTimeout(() => { waiting.current.delete(id); resolve(); }, FLUSH_TIMEOUT);
      waiting.current.set(id, () => { clearTimeout(timer); resolve(); });
      bridge.send({ type: 'flush', id, hold });
    });
  }, []);

  // Locks the plot window while the scenario is replaced or removed.
  const held = useCallback(async action => {
    holds.current++;
    try { await flush(true); return await action(); }
    finally { if (!--holds.current) setReleases(value => value + 1); }
  }, [flush]);

  const command = useCallback(type => bridge?.send({ type }), []);
  return {
    supported: !!bridge, open, flush, held,
    openWindow: useCallback(() => command('open'), [command]),
    focus: useCallback(() => command('focus'), [command]),
    bringBack: useCallback(async () => { await flush(true); command('close'); }, [flush, command]),
  };
}
