import React from 'react';
import Modal from './Modal.jsx';

const shortcuts = [
  ['#! + Space', '章（中央揃え・最上位）'],
  ['# + Space', 'H1見出し'],
  ['## + Space', 'H2見出し'],
  ['Ctrl + U', '下線'],
  ['Ctrl + F / H', '本文の検索と置換'],
  ['### + Space', '小見出し'],
  ['> + Space', '共有情報・読み上げ文'],
  ['- + Space', '箇条書き'],
  ['**テキスト**', '太字'],
  ['!!! + Space', 'GMメモを開始（付箋ボタンでも可）'],
  ['::話者名 + Space', '話者名つきのセリフを開始'],
  ['Ctrl + Shift + D', '空のセリフを開始'],
  ['Ctrl + Enter', 'GMメモ・セリフの外へ移動'],
  ['Ctrl + Z', '元に戻す'],
  ['Ctrl + S', 'すぐに保存'],
];

export default function HelpDialog({ onClose }) {
  return <Modal title="使い方" onClose={onClose}>
    <p className="modal-description">Markdown記法が、入力したその場で整います。見出し・引用・リストは記号のあとにスペースを入力してください。</p>
    <div className="shortcut-list">{shortcuts.map(([key, value]) => <div key={key}><code>{key}</code><span>{value}</span></div>)}</div>
    <p className="hint-box">目次の矢印は、小見出しと本文もまとめて移動します。フローの詳細パネルで「対応する目次」を選ぶと、「本文を開く」で本文へ移動できます。まずフローでシーンやグループを作り、「本文を書く」で見出しと執筆欄を作成できます。所属グループはシーンを選んだときの詳細パネルから変更できます。既存の本文から作る場合は「その他」から「H1をグループ・H2をシーンに」を選んでください。シーン右側の点から、次のシーン左側の点へドラッグして接続できます。</p>
  </Modal>;
}
