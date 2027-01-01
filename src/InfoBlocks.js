import { Extension, wrappingInputRule } from '@tiptap/core';
import Blockquote from '@tiptap/extension-blockquote';
import { Plugin, Selection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { appendDialogue, dialogueDepth, focusSpeaker } from './dialogue-commands.js';

const labels = { blockquote: '共有情報', gmNote: 'GMメモ' };
const isEmptyParagraph = node => node?.type.name === 'paragraph' && !node.content.size;

// "> " always starts its own block. The default rule merges it into the block
// above, which made authors insert a blank line to keep two handouts apart.
export const SharedInformation = Blockquote.extend({
  addInputRules() { return [wrappingInputRule({ find: /^\s*>\s$/, type: this.type, joinPredicate: () => false })]; }
});

function infoDepth($pos) {
  for (let depth = $pos.depth; depth > 0; depth--) if (labels[$pos.node(depth).type.name]) return depth;
  return 0;
}

// Puts another block of the same kind directly after the current one.
export function appendInfoBlock(state, dispatch) {
  const { $to } = state.selection, depth = infoDepth($to);
  if (!depth) return false;
  const block = $to.node(depth), end = $to.end(depth), after = $to.after(depth);
  if (block.childCount === 1 && isEmptyParagraph(block.firstChild)) return true;
  if (!dispatch) return true;
  const { tr } = state;
  if (isEmptyParagraph(block.lastChild)) {
    // The line just opened with Enter becomes the new block, not a leftover gap.
    const split = end - block.lastChild.nodeSize;
    tr.split(split).setSelection(Selection.near(tr.doc.resolve(split + 3)));
  } else {
    tr.insert(after, block.type.create(null, state.schema.nodes.paragraph.create()));
    tr.setSelection(Selection.near(tr.doc.resolve(after + 2)));
  }
  dispatch(tr.scrollIntoView());
  return true;
}

// Divides the block at the caret. At the end of the block, it continues with an empty one.
export function splitInfoBlock(state, dispatch) {
  const { $to } = state.selection, depth = infoDepth($to);
  if (!depth) return false;
  const block = $to.node(depth), index = $to.index(depth), direct = $to.depth === depth + 1;
  const atStart = direct && $to.parentOffset === 0, atEnd = !direct || $to.parentOffset === $to.parent.content.size;
  const boundary = atStart ? index : index + 1;
  if ((atStart && index === 0) || ((atStart || atEnd) && boundary === block.childCount)) return appendInfoBlock(state, dispatch);
  if (!dispatch) return true;
  const { tr } = state;
  const middle = !atStart && !atEnd;
  const position = middle ? $to.pos : $to.posAtIndex(boundary, depth);
  tr.split(position, middle ? 2 : 1);
  tr.setSelection(Selection.near(tr.doc.resolve(position + (middle ? 4 : 3))));
  dispatch(tr.scrollIntoView());
  return true;
}

// Moves below the block, reusing an empty line that is already there.
export function leaveInfoBlock(state, dispatch) {
  const { $to } = state.selection;
  let depth = infoDepth($to);
  if (!depth) return false;
  if (depth > 1 && labels[$to.node(depth - 1).type.name]) depth--;
  const after = $to.after(depth);
  if (!dispatch) return true;
  const { tr } = state;
  if (!isEmptyParagraph(tr.doc.resolve(after).nodeAfter)) tr.insert(after, state.schema.nodes.paragraph.create());
  tr.setSelection(Selection.near(tr.doc.resolve(after + 1)));
  dispatch(tr.scrollIntoView());
  return true;
}

function continueButton(name, editor) {
  const dialogue = name === 'dialogue';
  return view => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'info-block-continue';
    button.contentEditable = 'false';
    button.tabIndex = -1;
    button.textContent = dialogue ? '＋ 次の人のセリフ' : `＋ 別の${labels[name]}を続ける`;
    button.title = dialogue ? '次の行に、別の話者のセリフを続けます（Ctrl+Shift+Enter）' : '空行を入れずに、次の枠を作ります（Ctrl+Shift+Enter）';
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', event => {
      event.preventDefault();
      if (dialogue) { view.focus(); appendDialogue(view.state, view.dispatch); focusSpeaker(editor); return; }
      appendInfoBlock(view.state, view.dispatch);
      view.focus();
    });
    return button;
  };
}

export const InfoBlocks = Extension.create({
  name: 'infoBlocks',
  addOptions() { return { showButton: true }; },
  addKeyboardShortcuts() {
    const run = command => () => command(this.editor.state, this.editor.view.dispatch);
    return { 'Mod-Shift-Enter': run(splitInfoBlock), 'Mod-Enter': run(leaveInfoBlock) };
  },
  addProseMirrorPlugins() {
    if (!this.options.showButton) return [];
    const { editor } = this;
    return [new Plugin({
      props: {
        decorations(state) {
          const { $to } = state.selection, line = dialogueDepth($to), depth = line || infoDepth($to);
          if (!depth) return null;
          // Between two lines of a conversation the button would cover the next one.
          if (line && state.doc.resolve($to.after(line)).nodeAfter?.type.name === 'dialogue') return null;
          const name = $to.node(depth).type.name;
          return DecorationSet.create(state.doc, [Decoration.widget($to.end(depth), continueButton(name, editor), {
            side: 1, key: `continue-${name}`, ignoreSelection: true, stopEvent: () => true
          })]);
        }
      }
    })];
  }
});
