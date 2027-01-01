import React from 'react';
import { Pilcrow, Plus } from 'lucide-react';
import Menu from './Menu.jsx';

// The desktop arrangement of the editor's controls. `items` keeps the order Editor.jsx builds.
export default function FormatToolbar({ items, disabled, editor }) {
  const [bold, italic, underline, search, chapter, h1, h2, h3, bullet, ordered, task, shared, gm, todo, dialogue, image, code, rule, undo, redo] = items;
  const focusText = () => editor.commands.focus(null, { scrollIntoView: false });
  const headings = [[chapter, '章'], [h1, 'H1'], [h2, 'H2'], [h3, '小見出し']];
  const current = headings.find(([item]) => item.active);
  const plain = { label: '標準', Icon: Pilcrow, checked: !current, action: () => editor.chain().focus().setParagraph().run() };
  const entry = (item, text) => ({ label: item.label, text, Icon: item.Icon, title: `${item.label}\n記法: ${item.syntax}`, action: item.action });
  const button = ({ Icon, label, syntax, action, active }) => <button key={label} type="button" disabled={disabled} title={`${label}\n記法: ${syntax}`} aria-label={label} aria-pressed={!!active} className={active ? 'active' : ''} onMouseDown={event => event.preventDefault()} onClick={action}><Icon size={16}/></button>;

  return <div className="editor-toolbar" role="toolbar" aria-label="本文の書式">
    <Menu className="style-menu" label="段落の種類" disabled={disabled} onReturn={focusText}
      items={[...headings.map(([item, text]) => ({ ...entry(item, text), checked: !!item.active })), plain]}>
      <span>{current ? current[1] : '標準'}</span>
    </Menu>
    {[bold, italic, underline].map(button)}
    <span className="toolbar-gap"/>
    {[shared, gm, dialogue, todo].map(button)}
    <span className="toolbar-gap"/>
    <Menu className="insert-menu" label="挿入" disabled={disabled} onReturn={focusText}
      items={[[bullet], [ordered, '番号付き'], [task], [image, '画像'], [code, 'コード'], [rule]].map(([item, text]) => entry(item, text))}>
      <Plus size={15} aria-hidden="true"/><span>挿入</span>
    </Menu>
    {button(search)}
    <span className="toolbar-gap"/>
    {[undo, redo].map(button)}
  </div>;
}
