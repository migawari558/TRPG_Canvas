import React from 'react';
import Modal from './Modal.jsx';

const groups = [
  ['見出し', [
    ['#! + Space', '章（中央揃え・最上位）'],
    ['# + Space', 'H1見出し'],
    ['## + Space', 'H2見出し'],
    ['### + Space', '小見出し'],
  ]],
  ['情報の枠とセリフ', [
    ['> + Space', '共有情報・読み上げ文を開始'],
    ['!!! + Space', 'GMメモを開始（付箋ボタンでも可）'],
    ['Ctrl + Shift + Enter', '空行を入れずに別の枠を続ける・途中で枠を分ける'],
    ['Ctrl + Enter', '枠やセリフの外へ移動'],
    ['::話者名 + Space', '話者名つきのセリフを開始'],
    ['Ctrl + Shift + D', '空のセリフを開始'],
  ]],
  ['文字とリスト', [
    ['**テキスト**', '太字'],
    ['Ctrl + U', '下線'],
    ['- + Space', '箇条書き'],
    ['[] + Space', 'チェックリスト'],
  ]],
  ['書きかけと資料', [
    ['Ctrl + Shift + M', 'TODOピンを置く（[TODO: メモ] と入力しても可）'],
    ['@', '登録したNPC・情報を呼び出す'],
  ]],
  ['操作', [
    ['Ctrl + F / H', '本文の検索と置換'],
    ['Ctrl + Z', '元に戻す'],
    ['Ctrl + S', 'すぐに保存'],
  ]],
];

export default function HelpDialog({ onClose }) {
  return <Modal title="使い方" onClose={onClose}>
    <p className="modal-description">記号を入力すると、その場で書式が整います。</p>
    {groups.map(([name, shortcuts]) => <section className="shortcut-group" key={name}>
      <h3>{name}</h3>
      {shortcuts.map(([key, value]) => <div key={key}><code>{key}</code><span>{value}</span></div>)}
    </section>)}
    <section className="shortcut-group">
      <h3>目次・プロット・相関図</h3>
      <ul className="help-flow">
        <li>目次の矢印は、小見出しと本文もまとめて移動します。</li>
        <li>プロットでは、本文とは別にシーン・情報・グループを並べて流れを考えられます。</li>
        <li>シーン右側の点から、次のシーン左側の点へドラッグすると接続できます。</li>
        <li>背景のドラッグで画面を移動、Shift＋ドラッグで範囲を選択します。</li>
        <li>「別ウィンドウで開く」を使うと、本文とプロットを並べて編集できます。</li>
        <li>左端のアイコンで、本文・プロット・相関図を切り替えます。</li>
        <li>相関図では、NPCや情報のカードを置き、端からドラッグして関係をつなぎます。</li>
        <li>表示設定の「書き心地」で、カーソルの動きや打鍵音などを選べます。</li>
      </ul>
    </section>
  </Modal>;
}
