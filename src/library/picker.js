import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

export const pickerKey = new PluginKey('libraryPicker');
const closed = { from: null, query: '' };

// The text typed after "@" at the caret, or null when the picker should not be there.
function queryAt(state, from) {
  const { selection } = state, { $from } = selection;
  if (!selection.empty || from < $from.start() || from >= selection.from || $from.parent.type.spec.code) return null;
  if ($from.marks().some(mark => mark.type.name === 'code')) return null;
  const typed = state.doc.textBetween(from, selection.from, null, '\uFFFC');
  const match = /^[@＠]([^\s@＠\uFFFC]{0,30})$/.exec(typed);
  if (!match) return null;
  // "a@b" is an address, not a reference.
  const before = state.doc.textBetween(Math.max($from.start(), from - 1), from, null, '\uFFFC');
  return /[A-Za-z0-9_.+-]/.test(before) ? null : match[1];
}

export const ReferencePicker = Extension.create({
  name: 'referencePicker',
  priority: 1000,
  addStorage() { return { onKey: null }; },
  addProseMirrorPlugins() {
    const { storage } = this;
    return [new Plugin({
      key: pickerKey,
      state: {
        init: () => closed,
        apply(tr, previous, _oldState, state) {
          if (tr.getMeta(pickerKey) === 'close') return closed;
          if (previous.from !== null) {
            const from = tr.mapping.map(previous.from, -1), query = queryAt(state, from);
            return query === null ? closed : { from, query };
          }
          // Only a freshly typed "@" opens it, not moving the caret into old text.
          if (!tr.docChanged || tr.getMeta('paste') || tr.getMeta('history$') || !state.selection.empty) return closed;
          const from = state.selection.from - 1;
          return from >= 0 && queryAt(state, from) === '' ? { from, query: '' } : closed;
        }
      },
      props: {
        handleKeyDown(view, event) {
          if (view.composing || event.isComposing || event.keyCode === 229 || pickerKey.getState(view.state).from === null) return false;
          return !!storage.onKey?.(event);
        }
      }
    })];
  }
});

export const closePicker = view => view.dispatch(view.state.tr.setMeta(pickerKey, 'close'));
