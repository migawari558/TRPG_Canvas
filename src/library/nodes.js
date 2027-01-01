import { Extension, InputRule, Node, mergeAttributes } from '@tiptap/core';
import CodeBlock from '@tiptap/extension-code-block';
import { Fragment, Slice } from '@tiptap/pm/model';
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state';
import { decodeContent, referenceToken, todoToken } from '../inline-tokens.mjs';

// A code block must be able to hold the atoms: otherwise converting a paragraph
// into code would silently delete them. They are saved there as their plain text.
export const ScenarioCodeBlock = CodeBlock.extend({ content: '(text | todoPin | libraryRef)*' });

// A deliberately small node view: the chip shows a short label, while the HTML
// (used for Markdown and the clipboard) carries the full saved spelling.
function chipView(render) {
  return ({ node, editor }) => {
    const dom = document.createElement('span');
    render(dom, node, editor);
    return {
      dom,
      update(next) { if (next.type !== node.type) return false; render(dom, next, editor); return true; },
      ignoreMutation: () => true
    };
  };
}

// kinds: Map of library names to kinds, or null where nothing checks them. A name that
// belongs to a character looks like any other text: no mark, no popover, no focus stop.
export function styleReference(dom, name, kinds) {
  const kind = kinds?.get(name), npc = kind === 'npc', unresolved = !!kinds && !kind;
  dom.className = `library-ref${npc ? ' npc' : ''}${unresolved ? ' unresolved' : ''}`;
  if (npc) { dom.removeAttribute('tabindex'); dom.removeAttribute('role'); dom.removeAttribute('aria-label'); return; }
  dom.tabIndex = 0;
  dom.setAttribute('role', 'button');
  dom.setAttribute('aria-label', `${name}（${unresolved ? '未登録の参照' : '参照'}）`);
}

const chip = { group: 'inline', inline: true, atom: true, selectable: true };

// Pins never stay inside code, where they would be saved as literal text and exported.
// Code over a selection skips them, a new code block hands them to a paragraph after
// it, and a reference in code becomes its plain name.
export function liftPinsFromCode(state) {
  const fixes = [];
  state.doc.descendants((node, pos) => {
    const code = node.marks.some(mark => mark.type.name === 'code');
    if (node.type.spec.code) {
      const pins = [];
      node.forEach((child, offset) => {
        const at = pos + 1 + offset;
        if (child.type.name === 'todoPin') { pins.push(child.type.create(child.attrs)); fixes.push({ at, node: child }); }
        else if (child.type.name === 'libraryRef') fixes.push({ at, node: child, name: true });
      });
      if (pins.length) fixes.push({ at: pos + node.nodeSize, pins });
      return false;
    }
    if (code && node.type.name === 'todoPin') fixes.push({ at: pos, node, unmark: true });
    if (code && node.type.name === 'libraryRef') fixes.push({ at: pos, node, name: true });
  });
  if (!fixes.length) return null;
  const tr = state.tr;
  // From the end, so that earlier positions stay valid.
  for (const fix of fixes.sort((a, b) => b.at - a.at)) {
    if (fix.pins) tr.insert(fix.at, state.schema.nodes.paragraph.create(null, fix.pins));
    else if (fix.unmark) tr.removeMark(fix.at, fix.at + 1, state.schema.marks.code);
    else if (fix.name && fix.node.attrs.name) tr.replaceWith(fix.at, fix.at + 1, state.schema.text(fix.node.attrs.name, fix.node.marks));
    else tr.delete(fix.at, fix.at + 1);
  }
  return tr;
}

export const TodoPin = Node.create({
  ...chip,
  name: 'todoPin',
  addOptions() { return { compact: false }; },
  addStorage() { return { edit: null }; },
  addProseMirrorPlugins() {
    // Part of the same undo step as the change that put a pin into code.
    return [new Plugin({ appendTransaction: (transactions, _old, state) => transactions.some(tr => tr.docChanged) ? liftPinsFromCode(state) : null })];
  },
  addAttributes() { return { memo: { default: '', parseHTML: element => element.getAttribute('data-memo') || '', renderHTML: attrs => ({ 'data-memo': attrs.memo }) } }; },
  parseHTML() { return [{ tag: 'span[data-todo-pin]' }]; },
  renderHTML({ HTMLAttributes, node }) { return ['span', mergeAttributes(HTMLAttributes, { 'data-todo-pin': '' }), todoToken(node.attrs.memo)]; },
  renderText({ node }) { return todoToken(node.attrs.memo); },
  addNodeView() {
    return chipView((dom, node) => {
      dom.className = 'todo-pin';
      dom.tabIndex = 0;
      dom.setAttribute('role', 'button');
      dom.textContent = 'TODO';
      dom.setAttribute('aria-label', node.attrs.memo ? `TODO: ${node.attrs.memo}` : 'TODO（メモなし）');
    });
  },
  addCommands() {
    return {
      // Never replaces the selection: the pin goes after it.
      insertTodo: (memo = '') => ({ state, tr, dispatch }) => {
        const position = state.selection.to, $position = state.doc.resolve(position);
        if ($position.parent.type.spec.code) return false;
        if (!dispatch) return true;
        const marks = (state.storedMarks || $position.marks()).filter(mark => mark.type.name !== 'code' && mark.type.name !== 'link');
        tr.replaceWith(position, position, this.type.create({ memo }, null, marks));
        let inserted = null;
        tr.doc.nodesBetween(position, Math.min(tr.doc.content.size, position + 3), (node, pos) => { if (inserted === null && node.type === this.type) inserted = pos; });
        if (inserted === null) return false;
        tr.setSelection(TextSelection.create(tr.doc, inserted + 1)).scrollIntoView();
        const { storage } = this;
        queueMicrotask(() => storage.edit?.(inserted));
        return true;
      }
    };
  },
  addKeyboardShortcuts() {
    return {
      // Ctrl+Shift+D already adds dialogue.
      'Mod-Shift-m': () => { if (this.options.compact || this.editor.view.composing) return false; return this.editor.commands.insertTodo(); },
      Enter: () => {
        const { selection } = this.editor.state;
        if (!(selection instanceof NodeSelection) || selection.node.type !== this.type || !this.storage.edit) return false;
        this.storage.edit(selection.from);
        return true;
      }
    };
  },
  addInputRules() {
    return [new InputRule({
      find: /\[TODO(?:[:：][ \u3000]*([^\]]*))?\]$/,
      handler: ({ state, range, match }) => {
        let atom = false;
        state.doc.nodesBetween(range.from, range.to, node => { if (node.isInline && !node.isText) atom = true; });
        if (atom || state.doc.textBetween(Math.max(0, range.from - 1), range.from) === '[') return null;
        const memo = (match[1] || '').trim();
        const marks = state.doc.resolve(range.from).marks().filter(mark => mark.type.name !== 'link');
        state.tr.replaceWith(range.from, range.to, this.type.create({ memo }, null, marks));
        const { storage } = this;
        if (!memo) queueMicrotask(() => storage.edit?.(range.from));
      }
    })];
  }
});

export const LibraryRef = Node.create({
  ...chip,
  name: 'libraryRef',
  addOptions() { return { compact: false }; },
  addStorage() { return { kinds: null, open: null }; },
  addAttributes() { return { name: { default: '', parseHTML: element => element.getAttribute('data-name') || '', renderHTML: attrs => ({ 'data-name': attrs.name }) } }; },
  parseHTML() { return [{ tag: 'span[data-library-ref]' }]; },
  renderHTML({ HTMLAttributes, node }) { return ['span', mergeAttributes(HTMLAttributes, { 'data-library-ref': '' }), referenceToken(node.attrs.name)]; },
  renderText({ node }) { return referenceToken(node.attrs.name); },
  addNodeView() {
    const { storage } = this;
    return chipView((dom, node) => {
      dom.textContent = dom.dataset.name = node.attrs.name;
      styleReference(dom, node.attrs.name, storage.kinds);
    });
  },
  addKeyboardShortcuts() {
    return {
      Enter: () => {
        const { selection } = this.editor.state;
        if (!(selection instanceof NodeSelection) || selection.node.type !== this.type || !this.storage.open) return false;
        this.storage.open(selection.node.attrs.name);
        return true;
      }
    };
  }
});

// Pasted "[TODO]" and "[[name]]" become chips at once rather than after reopening.
export const PasteTokens = Extension.create({
  name: 'pasteTokens',
  addProseMirrorPlugins() {
    return [new Plugin({
      props: {
        transformPasted(slice, view) {
          if (view.state.selection.$from.parent.type.spec.code) return slice;
          const original = { type: 'doc', content: slice.content.toJSON() || [] };
          const decoded = decodeContent(original);
          return decoded === original ? slice : new Slice(Fragment.fromJSON(view.state.schema, decoded.content), slice.openStart, slice.openEnd);
        }
      }
    })];
  }
});
