export const outlineTemplates = [
  ['企画', ['コンセプト・テーマ', '想定プレイ', 'ターゲット', 'PCの目的']],
  ['世界観', ['概要・雰囲気', '時代・歴史', '場所・環境', '組織・勢力']]
];

// Adds after the block holding the cursor; only an empty paragraph is ever replaced.
export function insertOutlineTemplate(editor, headings) {
  const { $to } = editor.state.selection;
  const block = $to.depth ? $to.node(1) : null;
  const empty = block?.type.name === 'paragraph' && !block.content.size;
  const from = !block ? $to.pos : empty ? $to.before(1) : $to.after(1);
  const to = empty ? $to.after(1) : from;
  const content = headings.flatMap(text => [
    { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text }] },
    { type: 'paragraph' }
  ]);
  // Leaves the cursor in the paragraph under the first heading.
  editor.chain().focus().insertContentAt({ from, to }, content).setTextSelection(from + headings[0].length + 3).run();
}
