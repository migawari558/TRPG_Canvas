// TODO pins and @ references are editor nodes only in memory. Saved files hold
// ordinary text, because released apps open unknown node types as an empty document.
const body = String.raw`(?:\\[\\\]]|[^\\\]\r\n])+`;
// A reference never swallows an ordinary "[" or a TODO next to it: "[[TODO]]" is a
// bracketed pin, and a third "[" belongs to the name only if the name closes it.
const name = String.raw`(?!TODO(?:\]|: ))(?!\[(?![^\[\]\r\n\\]*\\\]))(?:\\[\\\]]|(?!\[TODO(?:\]|: ))[^\\\]\r\n])+`;
// Only canonical spellings are read back, so that encode(decode(text)) === text.
const tokenSource = String.raw`\[TODO(?:: (${body}))?\]|\[\[(${name})\]\]`;
const stickyToken = new RegExp(tokenSource, 'y');

const oneLine = value => String(value ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ');
const escapeToken = value => oneLine(value).replace(/[\\\]]/g, '\\$&');
const unescapeToken = value => value.replace(/\\([\\\]])/g, '$1');
export const todoToken = memo => memo ? `[TODO: ${escapeToken(memo)}]` : '[TODO]';
// A name that would read back as a TODO stays ordinary text.
export const referenceToken = value => /^TODO(?:$|: )/.test(value) ? oneLine(value) : `[[${escapeToken(value)}]]`;

const isCode = node => !!node.marks?.some(mark => mark.type === 'code');

// Splits text into plain strings and { memo } / { name } tokens.
export function splitTokens(text) {
  const parts = [];
  let last = 0;
  const global = new RegExp(tokenSource, 'g');
  for (let match; (match = global.exec(text));) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(match[2] !== undefined ? { name: unescapeToken(match[2]) } : { memo: unescapeToken(match[1] || '') });
    last = global.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

// Visible words of saved text: TODO notes disappear and references become their name.
export function plainText(text) {
  if (!text.includes('[')) return text;
  return splitTokens(text).map(part => typeof part === 'string' ? part : part.name || '').join('');
}

function mergeText(nodes) {
  const result = [];
  for (const node of nodes) {
    const previous = result.at(-1);
    if (node.type === 'text' && previous?.type === 'text' && JSON.stringify(previous.marks || []) === JSON.stringify(node.marks || [])) {
      result[result.length - 1] = { ...previous, text: previous.text + node.text };
    } else result.push(node);
  }
  return result;
}

const textNode = (text, marks) => ({ type: 'text', text, ...(marks?.length ? { marks } : {}) });
const withMarks = (node, marks) => marks?.length ? { ...node, marks } : node;

// Rebuilds only the branches that change, so untouched documents stay identical.
function mapInline(node, replace, inCode = false) {
  if (!node?.content) return node;
  const code = inCode || node.type === 'codeBlock';
  let changed = false;
  const content = node.content.flatMap(child => {
    const next = child.content ? mapInline(child, replace, code) : replace(child, code);
    if (next !== child) changed = true;
    return next === null ? [] : next;
  });
  if (!changed) return node;
  const { content: _content, ...rest } = node;
  return content.length ? { ...rest, content: mergeText(content) } : rest;
}

// The second guard behind the editor's own rule: a pin inside code would be saved as
// literal text and exported with its memo, so it moves just after the block.
function liftFromCode(node) {
  if (!node?.content) return node;
  let changed = false;
  const content = node.content.flatMap(child => {
    let next = child;
    if (child.type === 'codeBlock' && child.content?.some(item => item.type !== 'text')) {
      const pins = child.content.filter(item => item.type === 'todoPin').map(({ marks: _marks, ...pin }) => pin);
      const kept = child.content.filter(item => item.type !== 'todoPin').map(item => item.type === 'libraryRef' ? textNode(item.attrs?.name) : item);
      const { content: _content, ...block } = child;
      if (kept.length) block.content = mergeText(kept);
      next = pins.length ? [block, { type: 'paragraph', content: pins }] : block;
    } else if (child.content) next = liftFromCode(child);
    else if (isCode(child) && child.type === 'todoPin') next = withMarks({ type: 'todoPin', attrs: child.attrs }, child.marks.filter(mark => mark.type !== 'code'));
    else if (isCode(child) && child.type === 'libraryRef') next = textNode(child.attrs?.name, child.marks);
    if (next !== child) changed = true;
    return next;
  });
  return changed ? { ...node, content: mergeText(content) } : node;
}

export function encodeContent(json) {
  return mapInline(liftFromCode(json), node => {
    if (node.type === 'todoPin') return textNode(todoToken(node.attrs?.memo), node.marks);
    if (node.type === 'libraryRef') return textNode(referenceToken(node.attrs?.name), node.marks);
    return node;
  });
}

export function decodeContent(json) {
  return mapInline(json, (node, inCode) => {
    if (node.type !== 'text' || inCode || isCode(node) || !node.text.includes('[')) return node;
    const parts = splitTokens(node.text);
    if (parts.every(part => typeof part === 'string')) return node;
    return parts.map(part => typeof part === 'string' ? textNode(part, node.marks)
      : part.name !== undefined ? withMarks({ type: 'libraryRef', attrs: { name: part.name } }, node.marks)
        : withMarks({ type: 'todoPin', attrs: { memo: part.memo } }, node.marks));
  });
}

// For exported documents. A block that held nothing but TODO notes is left out.
export function stripForExport(json) {
  const stripped = mapInline(json, (node, inCode) => {
    // Live pins are dropped wherever they are; only literal text in code is kept.
    if (node.type === 'todoPin') return null;
    if (node.type === 'libraryRef') return node.attrs?.name ? textNode(node.attrs.name, node.marks) : null;
    if (inCode || node.type !== 'text' || isCode(node)) return node;
    const text = plainText(node.text);
    return text === node.text ? node : text ? textNode(text, node.marks) : null;
  });
  return dropEmptied(json, stripped);
}

const containers = ['doc', 'blockquote', 'gmNote'];
const visibleText = node => node.type === 'text' ? node.text : node.content ? node.content.map(visibleText).join('') : ['paragraph', 'heading', 'hardBreak'].includes(node.type) ? '' : '\uFFFC';
function dropEmptied(before, after) {
  // Inline lists were already rewritten; only lists of blocks need a second look.
  if (before === after || !before.content || before.content.some(child => ['text', 'todoPin', 'libraryRef', 'hardBreak'].includes(child.type))) return after;
  // mapInline never removes a block, so both lists stay aligned.
  const content = before.content.flatMap((original, index) => {
    const node = after.content[index];
    if (containers.includes(before.type) && original !== node && ['paragraph', 'heading'].includes(node.type) && !visibleText(node).trim()) return [];
    return [dropEmptied(original, node)];
  });
  // A quote or note always keeps one paragraph.
  return { ...after, content: content.length ? content : [{ type: 'paragraph' }] };
}

export function countReferences(json) {
  let count = 0;
  (function visit(node, inCode) {
    if (!node) return;
    if (node.type === 'libraryRef' && !inCode) count++;
    else if (node.type === 'text' && !inCode && !isCode(node) && node.text.includes('[[')) count += splitTokens(node.text).filter(part => part.name !== undefined).length;
    for (const child of node.content || []) visit(child, inCode || node.type === 'codeBlock');
  })(json, false);
  return count;
}

export function countTodos(json) {
  let count = 0;
  (function visit(node, inCode) {
    if (!node) return;
    if (node.type === 'todoPin' && !inCode) count++;
    else if (node.type === 'text' && !inCode && !isCode(node) && node.text.includes('[')) count += splitTokens(node.text).filter(part => part.memo !== undefined).length;
    for (const child of node.content || []) visit(child, inCode || node.type === 'codeBlock');
  })(json, false);
  return count;
}

function tokenRule(state, silent) {
  if (state.src.charCodeAt(state.pos) !== 0x5b) return false;
  stickyToken.lastIndex = state.pos;
  const match = stickyToken.exec(state.src);
  // Ahead of the link rule: "[[name]](remark)" stays a name followed by a remark.
  if (!match || stickyToken.lastIndex > state.posMax) return false;
  // Only a bare "[TODO]" before a web address stays the link someone wrote.
  if (match[0] === '[TODO]' && /^\((?:https?:|mailto:)/.test(state.src.slice(state.pos + 6, state.pos + 14))) return false;
  if (!silent) {
    const token = state.push('scenario_token', 'span', 0);
    token.content = match[0];
    token.meta = match[2] !== undefined ? { name: unescapeToken(match[2]) } : { memo: unescapeToken(match[1] || '') };
  }
  state.pos += match[0].length;
  return true;
}

// Render with { plain: true } in the environment to drop notes from an export.
export function inlineTokenPlugin(md) {
  md.inline.ruler.before('link', 'scenario_token', tokenRule);
  // "[TODO]: ..." at the start of a line is a note, not a link definition.
  const reference = md.block.ruler.__rules__.find(rule => rule.name === 'reference').fn;
  md.block.ruler.at('reference', (state, start, end, silent) =>
    !/^\[(?:TODO[\]:]|\[)/.test(state.src.slice(state.bMarks[start] + state.tShift[start], state.eMarks[start])) && reference(state, start, end, silent));
  md.renderer.rules.scenario_token = (tokens, index, _options, env) => {
    const { content, meta } = tokens[index], escape = md.utils.escapeHtml;
    if (env?.plain) return meta.name === undefined ? '' : escape(meta.name);
    const attribute = meta.name === undefined ? `data-todo-pin="" data-memo="${escape(meta.memo)}"` : `data-library-ref="" data-name="${escape(meta.name)}"`;
    return `<span ${attribute}>${escape(content)}</span>`;
  };
}

export function addInlineTokenRules(converter) {
  // Keeps a following "(" from reading as a link address elsewhere.
  const guard = node => node.nextSibling?.textContent.startsWith('(') ? '\\' : '';
  converter.addRule('todoPin', { filter: node => node.nodeName === 'SPAN' && node.hasAttribute('data-todo-pin'), replacement: (_content, node) => todoToken(node.getAttribute('data-memo')) + guard(node) });
  converter.addRule('libraryRef', { filter: node => node.nodeName === 'SPAN' && node.hasAttribute('data-library-ref'), replacement: (_content, node) => referenceToken(node.getAttribute('data-name')) + guard(node) });
}
