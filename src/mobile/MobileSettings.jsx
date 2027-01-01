import React, { useState, useSyncExternalStore } from 'react';
import { FolderOpen } from 'lucide-react';
import { getThemes } from '../themes.mjs';
import { getTypingSettings, setTypingSettings, subscribeTyping } from '../typing/settings.mjs';
import { ScenarioFiles } from './files.mjs';
import Sheet from './Sheet.jsx';

// The phone offers only what its own keyboard does not take care of.
const typingOptions = [
  ['focus', '今の段落に集中', '書いている段落のほかを淡くします'],
  ['blockEntrance', '枠がふわっと開く', '共有情報やGMメモを作ると、やわらかく現れます']
];

export default function MobileSettings({ design, onDesign, native, busy, run, onPick, onClose }) {
  const [update, setUpdate] = useState(null);
  const typing = useSyncExternalStore(subscribeTyping, getTypingSettings);
  return <Sheet title="設定" label="スマホの設定" closeLabel="設定を閉じる" className="notes mobile-settings" onClose={onClose}>
    <h2>デザイン</h2>
    <label className="mobile-setting">本文サイズ <output>{design.fontSize}px</output><input aria-label="スマホ本文サイズ" type="range" min="10" max="24" step="1" value={design.fontSize} onChange={event => onDesign({ ...design, fontSize: Number(event.target.value) })}/></label>
    <label className="mobile-setting">配色テーマ<select aria-label="スマホ配色テーマ" value={design.theme} onChange={event => onDesign({ ...design, theme: event.target.value })}>{getThemes().map(theme => <option key={theme.id} value={theme.id}>{theme.name}</option>)}</select></label>
    <div className="mobile-design-sample" style={{ fontSize: design.fontSize }}>霧の向こうに、物語がある。<br/>探索者たちは灯台へ向かう。</div>
    <button type="button" onClick={() => onDesign({ theme: 'mono', fontSize: 14 })}>表示設定を初期値に戻す</button>
    <fieldset className="typing-settings"><legend>書き心地</legend>{typingOptions.map(([key, name, hint]) => <div className="typing-option" key={key}>
      <label><span><strong>{name}</strong><small>{hint}</small></span><input type="checkbox" role="switch" aria-label={name} checked={typing[key]} onChange={event => setTypingSettings({ [key]: event.target.checked })}/></label>
    </div>)}</fieldset>
    <h2>保存先</h2>
    <p><strong>自動保存：この端末</strong><br/>本文・メモ・登録した情報の下書きを端末内に保存します。</p>
    <p><strong>ファイル保存：Drive・端末など</strong><br/>連携済みのファイルは入力後に自動保存し、保存時に競合を確認します。元ファイルの変更はシナリオを開き直した時に読み込みます。新規シナリオはメニューの「元ファイルに保存」で初回の保存先を選びます。</p>
    <button type="button" className="mobile-primary" disabled={busy} onClick={onPick}><FolderOpen size={18}/>保存先のファイルを開く</button>
    <p>Driveアプリへログインし、ファイル選択画面でDriveを選んでください。固定の同期フォルダは使用しません。</p>
    <h2>アプリの更新</h2>
    <button type="button" className="mobile-secondary" disabled={busy} onClick={() => run(async () => { setUpdate(native ? await ScenarioFiles.checkUpdate() : { unreleased: true }); })}>更新を確認</button>
    {update && <p>{update.unreleased ? 'Android正式版はまだ公開されていません。試作APKはGitHub Actionsから取得してください。' : update.available ? `新しいAndroid版 ${update.latest} があります。` : `現在のAndroid版 ${update.installed} は最新版です。`}</p>}
    {update?.available && <button type="button" className="mobile-primary" onClick={() => run(() => ScenarioFiles.openReleases())}>更新APKの配布ページを開く</button>}
    <p>正式版はAPKをダウンロード後、Androidの案内に従って上書きインストールします。</p>
  </Sheet>;
}
