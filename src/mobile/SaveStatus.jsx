import React from 'react';
import { AlertTriangle, Check, Smartphone, RefreshCw, Save, UploadCloud } from 'lucide-react';
import Sheet from './Sheet.jsx';

// Alarming words are kept for a failed draft save, a sync error or a conflict.
function describe(entry, syncState, filePending, failed) {
  if (failed) return { tone: 'error', Icon: AlertTriangle, text: '端末への下書き保存に失敗しました', short: '保存エラー' };
  if (syncState === 'error') return { tone: 'error', Icon: AlertTriangle, text: '同期を再試行します', short: '同期エラー' };
  if (syncState === 'syncing') return { tone: 'busy', Icon: RefreshCw, text: 'ファイル同期中' };
  if (!entry.uri) return { tone: 'device', Icon: Smartphone, text: '保存先のファイルは未選択', short: '端末のみ' };
  if (filePending) return { tone: 'pending', Icon: UploadCloud, text: 'ファイル保存待ち' };
  return { tone: 'saved', Icon: Check, text: 'ファイルに保存済み' };
}

// Quiet while all is well; an error or a scenario without a file says so in words.
export function SaveButton({ entry, syncState, filePending, dirty, failed, onClick }) {
  const { tone, Icon, text, short } = describe(entry, syncState, filePending, failed);
  const device = failed ? '端末への保存に失敗' : dirty ? '端末に保存中…' : '端末に保存済み';
  return <button type="button" className={`mobile-status ${tone}`} aria-label={`保存状況を表示（${device}）`} title={`${device}・${text}`} onClick={onClick}>
    <Icon size={20}/>{short && <span>{short}</span>}<span className="mobile-sr" role="status">{text}</span>
  </button>;
}

export function SaveSheet({ entry, syncState, filePending, dirty, failed, busy, onSave, onClose }) {
  return <Sheet title="保存状況" className="notes mobile-save-sheet" onClose={onClose}>
    <h2>この端末</h2><p>{failed ? '下書きを保存できませんでした。端末の空き容量を確認してください。' : dirty ? '下書きを保存しています' : '下書きを保存済みです'}</p>
    <h2>元ファイル</h2>
    {entry.uri
      ? <><p>{entry.name || '連携ファイル'}{entry.provider && <><br/>{entry.provider}</>}</p><p>{syncState === 'syncing' ? '元ファイルと同期しています' : syncState === 'error' ? '同期を再試行します。下書きはこの端末に保持しています。' : filePending ? '元ファイルへの自動保存を待っています' : '元ファイルに保存済みです。Driveなどのクラウドへの反映には時間がかかることがあります。'}</p></>
      : <p>初回は保存先を選択してください。Driveや端末のファイルへ保存できます。</p>}
    <button type="button" className="mobile-primary" disabled={busy} onClick={onSave}><Save size={18}/>{entry.uri ? '元ファイルに保存' : '保存先を選んで保存'}</button>
  </Sheet>;
}
