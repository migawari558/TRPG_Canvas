import React from 'react';
import { isDesktop } from '../api.js';
import Modal from './Modal.jsx';

export default function DeleteDialog({ title, error, busy, onClose, onConfirm }) {
  return <Modal title="シナリオを削除しますか？" onClose={() => !busy && onClose()}>
    <p className="delete-title">「{title}」</p>
    <p className="modal-description">{isDesktop ? '本文・フローチャートを含むシナリオファイルをWindowsのゴミ箱へ移します。' : '本文・フローチャートをこのブラウザから削除します。この操作は元に戻せません。'}</p>
    {isDesktop && <p className="hint-box">同期フォルダを利用している場合、削除も他の端末に同期されます。</p>}
    {error && <p className="delete-error" role="alert">{error}</p>}
    <div className="delete-actions">
      <button className="secondary-button" disabled={busy} onClick={onClose}>キャンセル</button>
      <button className="delete-confirm" disabled={busy} onClick={onConfirm}>{busy ? '削除中…' : isDesktop ? 'ゴミ箱へ移す' : '削除する'}</button>
    </div>
  </Modal>;
}
