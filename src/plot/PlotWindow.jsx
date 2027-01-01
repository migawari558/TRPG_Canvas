import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Undo2 } from 'lucide-react';
import Flow from '../Flow.jsx';
import { desktopThemeVariables } from '../desktop-themes.mjs';
import { isDarkTheme, loadCustomThemes, normalizeAppearance } from '../themes.mjs';
import { clientChange, clientReceive, idleClient } from './plot-sync.mjs';

const saveLabels = { saved: '保存済み', saving: '保存中…', dirty: '未保存', error: '保存エラー' };

// Commits whatever is still being typed, including an unconfirmed IME conversion.
function commitPending() {
  flushSync(() => document.activeElement?.blur?.());
  flushSync(() => document.querySelector('.flow-edge-editor')?.requestSubmit());
}

export default function PlotWindow() {
  const bridge = window.canvas.plot;
  const [view, setView] = useState(idleClient), [, setThemeRevision] = useState(0);
  const state = useRef(idleClient), root = useRef(null);

  const apply = useCallback(result => {
    state.current = result.state; setView(result.state);
    if (result.send) bridge.send(result.send);
  }, [bridge]);
  const changeFlow = useCallback(flow => apply(clientChange(state.current, flow)), [apply]);
  // The main process asks for pending input before it closes this window.
  const returnToMain = useCallback(() => bridge.send({ type: 'return' }), [bridge]);

  useEffect(() => {
    loadCustomThemes();
    const remove = bridge.onMessage(message => {
      if (message.type === 'state') apply(clientReceive(state.current, message));
      else if (message.type === 'flush') {
        commitPending();
        if (message.hold) root.current.inert = true;
        bridge.send({ type: 'flushed', id: message.id });
      } else if (message.type === 'release') root.current.inert = false;
    });
    const themes = () => { loadCustomThemes(); setThemeRevision(value => value + 1); };
    const save = event => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      if (event.isComposing) return;
      const field = document.activeElement;
      field?.blur?.(); field?.focus?.();
      bridge.send({ type: 'save' });
    };
    window.addEventListener('storage', themes);
    window.addEventListener('keydown', save);
    bridge.send({ type: 'ready' });
    return () => { remove(); window.removeEventListener('storage', themes); window.removeEventListener('keydown', save); };
  }, [apply, bridge]);

  const title = view.session ? view.title || '無題のシナリオ' : 'プロット';
  useEffect(() => { document.title = view.session ? `${title} - プロット` : 'プロット - TRPG Canvas'; }, [title, view.session]);

  const appearance = normalizeAppearance(view.appearance || {});
  const style = {
    ...desktopThemeVariables(appearance.theme, appearance),
    colorScheme: isDarkTheme(appearance.theme) ? 'dark' : 'light',
    '--ui-scale': appearance.uiScale / 100,
  };
  return <div ref={root} className="app plot-app" data-theme={appearance.theme} style={style}>
    {view.session
      ? <Flow key={view.session} flow={view.flow} onChange={changeFlow} onReturnWindow={returnToMain} heading={<><strong>{title}</strong><span className="plot-save-state" role="status">{saveLabels[view.saveState]}</span></>}/>
      : <div className="plot-idle">
        <p role="status">シナリオを開くと、ここにプロットが表示されます</p>
        <button className="secondary-button" onClick={returnToMain}><Undo2 size={16}/>元のウィンドウに戻す</button>
      </div>}
  </div>;
}
