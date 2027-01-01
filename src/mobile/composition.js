// Android keyboards are almost always composing. Before the document changes, the
// composition is committed as typed (never rewritten) and only then is `action` run.
export function afterComposition(editor, action) {
  const view = editor.view;
  if (!view.composing) { action(); return; }
  view.dom.blur();
  let tries = 0;
  const wait = () => {
    if (editor.isDestroyed) return;
    if (view.composing && tries++ < 25) { setTimeout(wait, 20); return; }
    if (!view.composing) action();
  };
  // ProseMirror reads the committed text a moment after compositionend.
  setTimeout(wait, 50);
}
