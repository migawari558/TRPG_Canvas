import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { searchKey } from '../SearchReplace.js';
import { createCaret } from './caret.js';
import { recordCharacters } from './dailyStore.js';
import { getTypingSettings, subscribeTyping } from './settings.mjs';
import { isTypingKey, playKeySound } from './sound.js';
import { characterDelta, createdBlocks, isAuthorEdit } from './transaction.mjs';

const typingKey = new PluginKey('typingFeel');
const caretKeys = new Set(['Enter', 'Backspace', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Process', 'Tab']);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const dims = state => state.selection.empty && !searchKey.getState(state)?.query;

// Keeps the line being written in the middle of the page.
function centerLine(view, scroller) {
  try {
    const line = view.coordsAtPos(view.state.selection.head), box = scroller.getBoundingClientRect();
    const delta = (line.top + line.bottom) / 2 - (box.top + box.height / 2);
    if (Math.abs(delta) > 2) scroller.scrollTo({ top: scroller.scrollTop + delta, behavior: 'instant' });
  } catch {}
}

// Watches input without ever handling it: no listener here cancels or changes an event.
function typingView(view) {
  const dom = view.dom;
  let frame = 0, caret = null, host = null, scroller = null;
  let composing = false, follow = false, hint = null, snap = false;

  const schedule = () => { frame ||= requestAnimationFrame(paint); };
  const reflow = () => { snap = true; schedule(); };
  function attach() {
    // EditorContent moves the editor into the page after the view is created.
    const parent = dom.parentElement;
    if (!parent?.closest('.editor-scroll')) return false;
    if (host !== parent) {
      caret?.destroy(); host?.classList.remove('typing-host', 'typing-focus');
      scroller?.classList.remove('typing-typewriter');
      host = parent; host.classList.add('typing-host');
      scroller = host.closest('.editor-scroll'); caret = createCaret(view, host);
      resize.observe(host); resize.observe(dom);
      const app = host.closest('.app');
      if (app) restyle.observe(app, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });
    }
    return true;
  }
  function paint() {
    frame = 0;
    if (view.isDestroyed || !attach()) return;
    const settings = getTypingSettings();
    host.classList.toggle('typing-focus', settings.focus && view.hasFocus() && dims(view.state));
    scroller.classList.toggle('typing-typewriter', settings.typewriter);
    if (composing) return caret.hide();
    if (follow && settings.typewriter && view.state.selection.empty && view.hasFocus()) centerLine(view, scroller);
    follow = false;
    if (settings.caret && !calm()) caret.update({ hint, snap });
    else caret.hide();
    snap = false;
  }

  const listeners = [
    [dom, 'keydown', event => {
      if (getTypingSettings().sound && isTypingKey(event)) playKeySound();
      const key = event.key;
      if (key.length === 1 ? !event.ctrlKey && !event.metaKey : caretKeys.has(key)) follow = true;
      hint = { side: key === 'Home' || key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1 };
      schedule();
    }],
    [dom, 'compositionstart', () => { composing = true; follow = false; caret?.hide(); }],
    [dom, 'compositionend', () => { composing = false; follow = true; hint = { side: -1 }; schedule(); }],
    [dom, 'mousedown', event => { follow = false; hint = { x: event.clientX, y: event.clientY }; schedule(); }],
    [dom, 'wheel', () => { follow = false; }],
    [dom, 'focus', schedule],
    [dom, 'blur', () => { composing = false; follow = false; caret?.hide(); schedule(); }],
    [document, 'selectionchange', () => { if (view.hasFocus()) schedule(); }],
    [document.fonts, 'loadingdone', reflow],
    [window, 'resize', reflow],
    [window, 'focus', schedule],
    [window, 'blur', () => caret?.hide()]
  ];
  listeners.forEach(([target, type, handler]) => target.addEventListener(type, handler, { passive: true }));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  motion.addEventListener('change', schedule);
  const resize = new ResizeObserver(reflow), restyle = new MutationObserver(reflow);
  const unsubscribe = subscribeTyping(() => {
    // Redraws the focus decoration with the new setting.
    if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(typingKey, true).setMeta('addToHistory', false));
    reflow();
  });
  schedule();

  return {
    update: schedule,
    destroy() {
      cancelAnimationFrame(frame);
      listeners.forEach(([target, type, handler]) => target.removeEventListener(type, handler));
      motion.removeEventListener('change', schedule);
      resize.disconnect(); restyle.disconnect(); unsubscribe();
      caret?.destroy();
      host?.classList.remove('typing-host', 'typing-focus');
      scroller?.classList.remove('typing-typewriter');
    }
  };
}

// The phone keeps only paragraph focus: its keyboard owns the caret, sounds and scrolling.
function touchView(view) {
  let frame = 0;
  const apply = () => {
    frame = 0;
    if (view.isDestroyed) return;
    const host = view.dom.parentElement;
    host?.classList.add('typing-host');
    host?.classList.toggle('typing-focus', getTypingSettings().focus && view.hasFocus() && dims(view.state));
  };
  const schedule = () => { frame ||= requestAnimationFrame(apply); };
  view.dom.addEventListener('focus', schedule);
  view.dom.addEventListener('blur', schedule);
  const unsubscribe = subscribeTyping(() => {
    if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(typingKey, true).setMeta('addToHistory', false));
  });
  schedule();
  return {
    update: schedule,
    destroy() { cancelAnimationFrame(frame); view.dom.removeEventListener('focus', schedule); view.dom.removeEventListener('blur', schedule); unsubscribe(); }
  };
}

// Manuscript only: caret, paragraph focus, typewriter scrolling, block entrance,
// key sounds and the daily character count.
export const TypingFeel = Extension.create({
  name: 'typingFeel',
  addOptions() { return { touch: false }; },
  onTransaction({ editor, transaction }) {
    if (!isAuthorEdit(transaction)) return;
    recordCharacters(characterDelta(transaction));
    if (!getTypingSettings().blockEntrance || calm()) return;
    for (const pos of createdBlocks(transaction)) {
      // clip-path and opacity leave text positions alone, so the caret stays in place.
      editor.view.nodeDOM(pos)?.animate?.([
        { opacity: .2, clipPath: 'inset(0 0 70% 0 round 8px)' },
        { opacity: 1, clipPath: 'inset(0 0 0 0 round 8px)' }
      ], { duration: 180, easing: 'ease-out', id: 'typing-block-entrance' });
    }
  },
  addProseMirrorPlugins() {
    return [new Plugin({
      key: typingKey,
      props: {
        decorations(state) {
          if (!getTypingSettings().focus || !dims(state)) return null;
          const { $head } = state.selection;
          if (!$head.depth) return null;
          return DecorationSet.create(state.doc, [Decoration.node($head.before(1), $head.after(1), { class: 'typing-current' })]);
        }
      },
      view: this.options.touch ? touchView : typingView
    })];
  }
});
