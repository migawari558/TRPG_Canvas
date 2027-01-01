import { Selection } from '@tiptap/pm/state';

const isEmptyParagraph = node => node?.type.name === 'paragraph' && !node.content.size;

export function dialogueDepth($pos) {
  for (let depth = $pos.depth; depth > 0; depth--) if ($pos.node(depth).type.name === 'dialogue') return depth;
  return 0;
}

// Opens a line for the next speaker directly after the current one.
export function appendDialogue(state, dispatch) {
  const { $to } = state.selection, depth = dialogueDepth($to);
  if (!depth) return false;
  const block = $to.node(depth), end = $to.end(depth), after = $to.after(depth);
  // An unused line is enough; do not stack empty ones.
  if (!dispatch || (block.childCount === 1 && isEmptyParagraph(block.firstChild))) return true;
  const { tr } = state, attrs = { speaker: '' };
  if (isEmptyParagraph(block.lastChild)) {
    // The line just opened with Enter becomes the next speaker's.
    const split = end - block.lastChild.nodeSize;
    tr.split(split, 1, [{ type: block.type, attrs }]).setSelection(Selection.near(tr.doc.resolve(split + 3)));
  } else {
    tr.insert(after, block.type.create(attrs, state.schema.nodes.paragraph.create()));
    tr.setSelection(Selection.near(tr.doc.resolve(after + 2)));
  }
  dispatch(tr.scrollIntoView());
  return true;
}

// "::名前 " on a later line inside a dialogue hands that line, and what follows, to the next speaker.
export function changeSpeaker(state, range, speaker) {
  const $from = state.doc.resolve(range.from), depth = dialogueDepth($from);
  if (!depth || $from.depth !== depth + 1 || $from.index(depth) === 0) return false;
  const before = $from.before();
  state.tr.delete(range.from, range.to).split(before, 1, [{ type: $from.node(depth).type, attrs: { speaker } }]);
  state.tr.setSelection(Selection.near(state.tr.doc.resolve(before + 3)));
  return true;
}

// Moves the caret to the speaker field of the dialogue at the selection.
export function focusSpeaker(editor) {
  requestAnimationFrame(() => {
    if (editor.isDestroyed || document.activeElement?.closest('.dialogue-speaker')) return;
    const { $from } = editor.state.selection, depth = dialogueDepth($from);
    if (depth) editor.view.nodeDOM($from.before(depth))?.querySelector('.dialogue-speaker input')?.focus();
  });
}
