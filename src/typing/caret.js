import { TextSelection } from '@tiptap/pm/state';

// A drawn caret that glides between positions. The native caret is hidden only while
// this one is actually on screen, so any doubt falls back to the native one.
export function createCaret(view, host) {
  const caret = document.createElement('div');
  caret.className = 'typing-caret';
  caret.setAttribute('aria-hidden', 'true');
  host.append(caret);
  let movedAt = 0, last = '', blink = false;
  function hide() {
    host.classList.remove('typing-caret-on');
    last = '';
  }
  // At a soft line wrap one position has two places on screen; pick the one the author means.
  function measure(head, hint) {
    const atStart = view.state.selection.$head.parentOffset === 0;
    const before = view.coordsAtPos(head, atStart ? 1 : -1);
    if (atStart || !hint) return before;
    const after = view.coordsAtPos(head, 1);
    if (Math.abs(after.top - before.top) < 4) return before;
    if (hint.side) return hint.side > 0 ? after : before;
    const distance = box => Math.abs((box.top + box.bottom) / 2 - hint.y) * 4 + Math.abs(box.left - hint.x);
    return distance(after) < distance(before) ? after : before;
  }
  function update({ hint, snap = false } = {}) {
    const { selection } = view.state;
    if (!(selection instanceof TextSelection) || !selection.empty || !view.editable || !view.hasFocus() || !document.hasFocus()) return hide();
    let box, color;
    try {
      box = measure(selection.head, hint);
      const { node } = view.domAtPos(selection.head);
      color = getComputedStyle(node.nodeType === 1 ? node : node.parentElement).color;
    } catch { return hide(); }
    const origin = host.getBoundingClientRect(), height = box.bottom - box.top;
    if (!(height > 0) || !origin.width) return hide();
    const x = box.left - origin.left, y = box.top - origin.top;
    const next = `${Math.round(x * 4)},${Math.round(y * 4)},${Math.round(height)}`;
    caret.style.backgroundColor = color;
    if (next !== last) {
      const now = performance.now();
      // Gliding during fast typing would trail behind the text, so only isolated moves glide.
      caret.classList.toggle('glide', !snap && !!last && now - movedAt > 110);
      caret.style.transform = `translate(${x - 1}px, ${y}px)`;
      caret.style.height = `${height}px`;
      movedAt = now; last = next;
      blink = !blink;
      caret.classList.toggle('blink-a', blink);
      caret.classList.toggle('blink-b', !blink);
    }
    host.classList.add('typing-caret-on');
  }
  return { update, hide, destroy() { hide(); caret.remove(); } };
}
