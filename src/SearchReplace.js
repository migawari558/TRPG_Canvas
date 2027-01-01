import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { closeHistory } from '@tiptap/pm/history';

export const searchKey = new PluginKey('scenarioSearch');
export function findMatches(doc, query, caseSensitive = false) {
  if (!query || query.includes('\n') || query.includes('\r')) return [];
  const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), caseSensitive ? 'gu' : 'giu');
  const matches = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    // Reference names are searched like text. A run maps its characters to positions.
    let text = '', runs = [];
    const runAt = index => runs.findLast(run => run.index <= index);
    const flush = () => {
      regex.lastIndex = 0;
      for (let match; (match = regex.exec(text));) {
        const first = runAt(match.index), end = match.index + match[0].length, last = runAt(end - 1);
        const lead = match.index - first.index;
        matches.push({
          from: first.atom ? first.pos : first.pos + lead,
          to: last.atom ? last.pos + 1 : last.pos + end - last.index,
          lead: first.atom ? lead : 0, length: match[0].length
        });
      }
      text = ''; runs = [];
    };
    node.forEach((child, offset) => {
      const atom = child.type.name === 'libraryRef', value = atom ? child.attrs.name : child.isText ? child.text : null;
      if (value === null) return flush();
      if (value) { runs.push({ index: text.length, pos: pos + 1 + offset, atom }); text += value; }
    });
    flush(); return false;
  });
  return matches;
}
export const SearchReplace = Extension.create({
  name: 'scenarioSearch',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: searchKey,
      state: {
        init: () => ({ query: '', caseSensitive: false, matches: [], active: 0 }),
        apply(tr, previous) {
          const action = tr.getMeta(searchKey);
          if (!action && !tr.docChanged) return previous;
          const next = { ...previous, ...action };
          next.matches = findMatches(tr.doc, next.query, next.caseSensitive);
          if (action?.startAt !== undefined) { const index = next.matches.findIndex(m => m.from >= action.startAt); next.active = index < 0 ? 0 : index; }
          next.active = Math.max(0, Math.min(next.active, next.matches.length - 1));
          return next;
        }
      },
      props: { decorations(state) {
        const search = searchKey.getState(state);
        return DecorationSet.create(state.doc, search.matches.map((match, index) => Decoration.inline(match.from, match.to, { class: `search-match${index === search.active ? ' search-current' : ''}` })));
      } }
    })];
  }
});

export function setSearch(editor, action) {
  editor.view.dispatch(editor.state.tr.setMeta(searchKey, action).setMeta('addToHistory', false));
}
export function showSearchMatch(editor) {
  const search = searchKey.getState(editor.state), match = search.matches[search.active];
  if (!match) return;
  // Keep focus in the find field while moving the manuscript selection into view.
  editor.commands.setTextSelection(match);
  requestAnimationFrame(() => {
    const current = editor.view.dom.querySelector('.search-current');
    if (!current) return;
    const scroller = current.closest('.editor-scroll');
    if (!scroller) { current.scrollIntoView({ block: 'center' }); return; }
    const currentBox = current.getBoundingClientRect(), scrollerBox = scroller.getBoundingClientRect();
    const previousBehavior = scroller.style.scrollBehavior;
    scroller.style.scrollBehavior = 'auto';
    scroller.scrollTop += currentBox.top - scrollerBox.top - (scroller.clientHeight - currentBox.height) / 2;
    requestAnimationFrame(() => { scroller.style.scrollBehavior = previousBehavior; });
  });
}
export function replaceMatches(editor, replacement, all = false) {
  const search = searchKey.getState(editor.state), matches = all ? search.matches : search.matches.slice(search.active, search.active + 1);
  if (!matches.length || !editor.isEditable) return 0;
  const tr = closeHistory(editor.state.tr);
  // Matches that share a reference are rewritten together.
  const groups = [];
  for (const match of matches) {
    const group = groups.at(-1);
    if (group && match.from < group.to) { group.matches.push(match); group.to = Math.max(group.to, match.to); }
    else groups.push({ from: match.from, to: match.to, matches: [match] });
  }
  const name = node => node.type.name === 'libraryRef' ? node.attrs.name : '';
  let chip = false;
  for (const { from, to, matches: inside } of groups.reverse()) {
    const node = tr.doc.nodeAt(from), single = node?.type.name === 'libraryRef' && to === from + 1;
    let text = tr.doc.textBetween(from, to, '', name);
    for (const match of [...inside].reverse()) {
      const at = tr.doc.textBetween(from, match.from, '', name).length + match.lead;
      text = text.slice(0, at) + replacement + text.slice(at + match.length);
    }
    // Inside one reference the chip is renamed; across its edge it becomes text.
    chip = single && !!text;
    if (chip) tr.setNodeAttribute(from, 'name', text);
    else tr.insertText(text, from, to);
  }
  tr.setMeta(searchKey, { startAt: all ? 0 : matches[0].from + (chip ? 1 : replacement.length) });
  editor.view.dispatch(tr);
  editor.view.dispatch(closeHistory(editor.state.tr));
  return matches.length;
}
