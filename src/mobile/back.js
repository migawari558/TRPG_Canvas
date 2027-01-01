import { useEffect, useRef } from 'react';

// Open sheets and drawers, newest last. Android's Back button and Esc close the newest one.
const layers = [];

export function pushLayer(layer) {
  layers.push(layer);
  return () => { const at = layers.indexOf(layer); if (at >= 0) layers.splice(at, 1); };
}

export function useBack(open, close) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    return pushLayer(() => latest.current());
  }, [open]);
}

// A layer leaves when it has really closed, so a close that is refused can be asked again.
export function closeTopLayer() {
  const layer = layers[layers.length - 1];
  layer?.();
  return !!layer;
}
