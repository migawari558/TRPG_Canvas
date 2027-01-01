// Reads a single editor transaction. Cost follows the size of the change, not of the manuscript.
const countable = text => text.replace(/\s/g, '').length;
// A library reference shows its name, so it counts like the text the author typed to find it.
const leafText = node => node.type.name === 'libraryRef' ? node.attrs.name || '' : '';
const textIn = (node, from, to) => from < to ? countable(node.textBetween(from, to, '', leafText)) : 0;

// Loading, initialisation and setContent without an update are not the author's writing.
export const isAuthorEdit = tr => tr.docChanged && !tr.getMeta('preventUpdate') && tr.getMeta('addToHistory') !== false;

export function characterDelta(tr) {
  let delta = 0;
  tr.steps.forEach((step, index) => {
    if (!step.slice) return;
    const before = tr.docs[index], { from, to, gapFrom, gapTo } = step, { content } = step.slice;
    const removed = gapFrom === undefined ? textIn(before, from, to) : textIn(before, from, gapFrom) + textIn(before, gapTo, to);
    delta += countable(content.textBetween(0, content.size, '', leafText)) - removed;
  });
  return delta;
}

// Positions of shared-information and GM-memo blocks that this edit has just made.
export function createdBlocks(tr) {
  if (!isAuthorEdit(tr) || tr.getMeta('history$') || tr.getMeta('paste') || ['paste', 'drop'].includes(tr.getMeta('uiEvent'))) return [];
  const found = new Set();
  for (let index = 0; index < tr.steps.length; index++) {
    const step = tr.steps[index], size = tr.docs[index].content.size;
    if (step.from === 0 && step.to === size && size > 2) return []; // The whole manuscript was replaced.
    const rest = tr.mapping.slice(index + 1);
    step.getMap().forEach((_oldStart, _oldEnd, newStart, newEnd) => {
      const from = rest.map(newStart, -1), to = rest.map(newEnd, 1);
      if (from >= to) return;
      tr.doc.nodesBetween(from, to, (node, pos) => {
        if (pos >= from && pos < to && (node.type.name === 'blockquote' || node.type.name === 'gmNote')) found.add(pos);
        return !node.isTextblock;
      });
    });
  }
  // Several at once means pasted or imported material, not a block the author just opened.
  return found.size > 2 ? [] : [...found];
}
