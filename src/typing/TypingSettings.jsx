import React, { useSyncExternalStore } from 'react';
import { getTypingSettings, setTypingSettings, subscribeTyping } from './settings.mjs';
import { playKeySound } from './sound.js';

const options = [
  ['caret', 'なめらかカーソル', 'カーソルがすべるように動きます'],
  ['focus', '今の段落に集中', '書いている段落のほかを淡くします'],
  ['typewriter', '書く行を中央に', '入力中の行が画面の中ほどに保たれます'],
  ['blockEntrance', '枠がふわっと開く', '共有情報やGMメモを作ると、やわらかく現れます'],
  ['sound', '打鍵音', 'キーを打つと小さな音が鳴ります']
];

export default function TypingSettings() {
  const settings = useSyncExternalStore(subscribeTyping, getTypingSettings);
  return <fieldset className="typing-settings"><legend>書き心地</legend>{options.map(([key, name, hint]) => <div className="typing-option" key={key}>
    <label><span><strong>{name}</strong><small id={`typing-${key}-hint`}>{hint}</small></span><input type="checkbox" role="switch" aria-label={name} aria-describedby={`typing-${key}-hint`} checked={settings[key]} onChange={event => setTypingSettings({ [key]: event.target.checked })}/></label>
    {key === 'sound' && settings.sound && <div className="typing-volume"><input type="range" min="0" max="100" step="5" aria-label="打鍵音の音量" value={settings.volume} onChange={event => setTypingSettings({ volume: Number(event.target.value) })}/><output>{settings.volume}%</output><button type="button" className="secondary-button" onClick={() => playKeySound(settings.volume)}>試し聞き</button></div>}
  </div>)}</fieldset>;
}
