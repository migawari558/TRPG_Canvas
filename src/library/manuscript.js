import { cleanSpeaker } from '../dialogue-markdown.mjs';
import { normalizeLibrary } from '../library-model.mjs';

// Reads the live editor document, so positions are always usable for jumping.
const leafText = node => node.type.name === 'libraryRef' ? node.attrs.name : '';
const textOfNode = (node, separator = '') => node.textBetween(0, node.content.size, separator, leafText).trim();

// Names for the speaker field: in a conversation the one who spoke before last is likely next,
// and the one who spoke just now is least likely.
export function speakerSuggestions(doc, except, library) {
  const before = [], after = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'dialogue' && pos !== except && node.attrs.speaker) pos < except ? before.unshift(node.attrs.speaker) : after.push(node.attrs.speaker);
    return !node.isTextblock;
  });
  const last = before[0];
  const names = new Set([...before, ...normalizeLibrary(library).items.filter(item => item.kind === 'npc' && item.title).map(item => item.title), ...after]);
  if (names.delete(last)) names.add(last);
  return [...names];
}

// Kept for the Android layer until it moves to speakerSuggestions.
export const speakerNames = (doc, except) => speakerSuggestions(doc, except);

export function collectManuscript(doc) {
  const todos = [], blocks = [], names = new Set(), speakers = new Set();
  let text = null;
  let heading = '';
  doc.descendants((node, pos) => {
    if (node.type.name === 'heading') heading = textOfNode(node);
    if (node.type.name === 'dialogue') speakers.add(node.attrs.speaker);
    // Inside code the chips are only text.
    if (node.type.spec.code) return false;
    const code = node.marks.some(mark => mark.type.name === 'code');
    if (node.type.name === 'todoPin' && !code) todos.push({ pos, node, memo: node.attrs.memo, heading });
    if (node.type.name === 'libraryRef') names.add(node.attrs.name);
    if (node.type.name === 'blockquote' || node.type.name === 'gmNote') blocks.push({ pos, type: node.type.name, excerpt: textOfNode(node, ' ').slice(0, 60), heading });
  });
  // A character may also be written as plain text, so look for the name itself. Built only when asked.
  const mentions = name => speakers.has(name) || (text ??= doc.textBetween(0, doc.content.size, '\n', leafText)).includes(name);
  return { todos, blocks, names, mentions };
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Puts the caret at `caret`, brings the node at `pos` into view and highlights it briefly.
export function reveal(editor, pos, caret) {
  editor.commands.setTextSelection(caret);
  editor.view.focus();
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return;
    const element = editor.view.nodeDOM(pos);
    if (!element?.scrollIntoView) return;
    element.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' });
    element.animate([{ backgroundColor: 'var(--theme-soft)', outline: '3px solid var(--theme-accent)' }, { backgroundColor: 'var(--theme-soft)', outline: '3px solid var(--theme-accent)', offset: .6 }, { outline: '3px solid transparent' }], { duration: 1400 });
  });
}

// A character is also followed in the speaker names of dialogue.
export function renameReferences(editor, from, to, speakers = false) {
  const tr = editor.state.tr;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'libraryRef' && node.attrs.name === from) tr.setNodeAttribute(pos, 'name', to);
    if (speakers && node.type.name === 'dialogue' && node.attrs.speaker === from) tr.setNodeAttribute(pos, 'speaker', cleanSpeaker(to));
  });
  // Not a separate undo step: undoing text must not bring back a name the library no longer has.
  if (tr.docChanged) editor.view.dispatch(tr.setMeta('addToHistory', false));
}
