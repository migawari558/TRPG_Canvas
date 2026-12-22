import React from 'react';
import { Download, FolderOpen, RefreshCw } from 'lucide-react';
import { isDesktop } from '../api.js';
import Modal from './Modal.jsx';

function UpdateCard({ update }) {
  const { status, currentVersion, latestVersion, notes, progress, name, message, asset } = update.state;
  const checking = status === 'checking';
  return <section className="update-card">
    <div className="update-heading">
      <div><strong>アプリの更新</strong><small>現在のバージョン {currentVersion || '確認中…'}</small></div>
      <RefreshCw size={20}/>
    </div>
    {status === 'current' && <p className="update-success">最新版を使用しています。</p>}
    {status === 'available' && <>
      <p><strong>バージョン {latestVersion}</strong> を利用できます。</p>
      {notes && <p className="update-notes">{notes}</p>}
    </>}
    {status === 'downloading' && <>
      <p>更新ファイルをダウンロード中… {progress?.percent != null ? `${progress.percent}%` : ''}</p>
      <progress max="100" value={progress?.percent || 0}/>
    </>}
    {status === 'downloaded' && <p className="update-success">{name} をダウンロードしました。開いた後、画面の案内に従って更新してください。</p>}
    {status === 'error' && <p className="delete-error" role="alert">{message}</p>}
    <div className="update-actions">
      {!['available', 'downloading', 'downloaded'].includes(status) && <button className="secondary-button" disabled={checking} onClick={update.check}><RefreshCw size={16} className={checking ? 'spin' : ''}/>{checking ? '確認中…' : '更新を確認'}</button>}
      {status === 'available' && (asset
        ? <button className="primary-button" onClick={update.download}><Download size={16}/>更新をダウンロード</button>
        : <button className="primary-button" onClick={update.openReleasePage}><Download size={16}/>配布ページを開く</button>)}
      {status === 'downloaded' && <button className="primary-button" onClick={update.openDownloaded}><Download size={16}/>更新ファイルを開く</button>}
    </div>
  </section>;
}

export default function SettingsDialog({ workspace, busy, update, onChooseFolder, onClose }) {
  const updating = ['checking', 'downloading'].includes(update.state.status);
  return <Modal title="保存・同期とアプリの更新" onClose={() => !busy && !updating && onClose()}>
    <div className="folder-card"><FolderOpen size={25}/><div><strong>現在の保存先</strong><p>{workspace}</p></div></div>
    <p className="modal-description">Google DriveやDropboxの同期フォルダを選ぶと、サービス側のデスクトップアプリを通じて複数端末にデータを同期できます。</p>
    <div className="sync-steps">
      <div><span>1</span>各端末でDrive／Dropboxの同期を設定</div>
      <div><span>2</span>同じ共有フォルダを、このアプリの保存先に指定</div>
      <div><span>3</span>同期完了後、ライブラリの再読込ボタンで反映</div>
    </div>
    <div className="hint-box">同じシナリオの同時編集は避けてください。保存時に外部の変更を検知すると競合コピーを作成します。クラウド側で生成される競合ファイルは別途確認が必要です。</div>
    <p className="muted small">空のフォルダを選んだ場合は、現在のシナリオをコピーします。元のフォルダのファイルはそのまま残ります。</p>
    <button className="primary-button full-width" disabled={busy || !isDesktop} onClick={onChooseFolder}><FolderOpen size={17}/>保存先フォルダを選ぶ</button>
    {!isDesktop && <p className="muted small">フォルダ保存・同期はデスクトップ版で利用できます。</p>}
    {isDesktop && <UpdateCard update={update}/>}
  </Modal>;
}
