import React, { useEffect, useState } from 'react';
import { Check, RefreshCw, RotateCcw } from 'lucide-react';
import { desktopThemeVariables } from './desktop-themes.mjs';
import { resolveThemeFonts, themes, getThemes, getTheme, getCustomTheme, normalizeFontFamily, previewCustomTheme, saveCustomTheme, removeCustomTheme, defaultAppearance } from './themes.mjs';
import TypingSettings from './typing/TypingSettings.jsx';
import { setTypingSettings, typingDefaults } from './typing/settings.mjs';

const papers = ['#ffffff','#fbf6e9','#fff3f4','#edf6ef','#eef4fb','#f3effa',
  '#efefee','#f3e5cd','#f8e1df','#e0ece2','#dfeaf4','#e8e1f2',
  '#3e4146','#392f22','#3c202c','#203226','#243444','#342646',
  '#302729','#162c2b','#182638','#252136','#191a1e','#090909'];
const inks = ['#272933','#73512e','#963952','#a23825','#805d09','#42652c','#176450','#146272','#30599a','#554694','#803e85','#5a6370',
  '#090909','#533426','#761337','#772411','#604700','#254418','#004937','#004757','#16356c','#352479','#601658','#414858'];
const lights = ['#f6f3ed','#e3be98','#ffa7bc','#ffac90','#f0cf77','#b3da90','#81deba','#85dce5','#99c5ff','#beb2ff','#eca8ee','#bfc9d6',
  '#ffffff','#ffe1bf','#ffd6e4','#ffd5bf','#ffecac','#dbf9b7','#c4ffe6','#bef6ff','#d3eaff','#e3dbff','#ffdcfa','#e3e8ed'];

export function ThemePicker({ value, settings, onChange, label = 'テーマ' }) {
  const [draft, setDraft] = useState(null), [error, setError] = useState('');
  const selectedCustom = getCustomTheme(value);
  const preview = draft ? previewCustomTheme({ ...draft, name: draft.name.trim() || 'プレビュー' }) : null;
  const fonts = preview && resolveThemeFonts(preview.fonts, preview);
  function choose(theme) {
    setDraft(null);
    onChange(theme.id, theme.fonts ? {
      fontFamily: 'system', fontAdvanced: false, headingFontFamily: 'system',
      chapterFontFamily: 'system', dialogueFontFamily: 'body'
    } : {});
  }
  function startEditing() {
    const selected = getTheme(value), base = selectedCustom ? getTheme(selectedCustom.baseId) : selected;
    setDraft({ fonts: selectedCustom?.fonts || settings, id: selectedCustom?.id, name: selectedCustom?.name || `${base.name}カスタム`, baseId: base.id, background: selectedCustom?.background || base.colors.paper, accent: selectedCustom?.accent || base.colors.accent, heading: selectedCustom?.heading || base.colors.heading, quote: selectedCustom?.quote, note: selectedCustom?.note, code: selectedCustom?.code });
    setError('');
  }
  function selectBase(baseId) {
    const base = getTheme(baseId);
    setDraft(current => ({ ...current, baseId, name: current.id ? current.name : `${base.name}カスタム`, background: base.colors.paper, accent: base.colors.accent, heading: base.colors.heading, quote: undefined, note: undefined, code: undefined }));
  }
  function save() {
    try { const theme = saveCustomTheme(draft); choose(theme); setError(''); }
    catch (reason) { setError(reason.message); }
  }
  function remove() {
    try { removeCustomTheme(selectedCustom.id); onChange(selectedCustom.baseId); setDraft(null); setError(''); }
    catch (reason) { setError(reason.message); }
  }
  return <fieldset className="theme-picker"><legend>{label}</legend><div className="theme-grid">{getThemes().map(theme => <button key={theme.id} type="button" className={`theme-choice ${value === theme.id ? 'chosen' : ''}`} aria-label={`${label}：${theme.name}`} aria-pressed={value === theme.id} onClick={() => choose(theme)}>
    <span className="theme-swatch" style={desktopThemeVariables(theme.id)}><span>Aa</span><i/><i className="swatch-quote"/><i className="swatch-note"/>{value === theme.id && <Check size={15}/>}</span><strong>{theme.name}</strong><small>{theme.description}</small>
  </button>)}</div><button type="button" className="secondary-button theme-create" onClick={startEditing}>{selectedCustom ? 'このテーマを編集' : 'このテーマをもとに作る'}</button>
    {draft && <div className="theme-studio"><label>テーマ名<input aria-label="自作テーマ名" type="text" maxLength="30" value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })}/></label>
      <label>土台のテーマ<select aria-label="土台のテーマ" value={draft.baseId} onChange={event => selectBase(event.target.value)}>{themes.map(theme => <option key={theme.id} value={theme.id}>{theme.name}</option>)}</select></label>
      <div className="theme-color-controls">{[['background', '背景（本文）'], ['accent', 'アクセント'], ['heading', '見出し文字']].map(([key, name]) => (
        <div className="theme-colors" key={key} role="group" aria-label={name + 'の候補'}>
          <label>{name}<input type="color" aria-label={name} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })}/></label>
          <div className="theme-chips">{(key === 'background' ? papers : preview.dark ? lights : inks).map(color =>
            <button key={color} type="button" title={color} aria-label={name + ' ' + color} aria-pressed={draft[key] === color}
              style={{ backgroundColor: color }} onClick={() => setDraft({ ...draft, [key]: color })}/>
          )}</div>
        </div>
      ))}</div>
      <fieldset className="theme-blocks"><legend>枠の背景</legend><div className="theme-color-controls">{[['quote', '共有情報'], ['note', 'GMメモ'], ['code', 'コード']].map(([key, name]) => (
        <div className="theme-colors" key={key} role="group" aria-label={name + 'の背景の候補'}>
          <label>{name}<input type="color" aria-label={name + 'の背景'} value={preview.colors[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })}/></label>
          <button type="button" className="theme-auto" aria-label={name + 'の背景を自動にする'} aria-pressed={!draft[key]} onClick={() => setDraft({ ...draft, [key]: undefined })}>自動</button>
          <div className="theme-chips">{papers.map(color =>
            <button key={color} type="button" title={color} aria-label={name + 'の背景 ' + color} aria-pressed={draft[key] === color}
              style={{ backgroundColor: color }} onClick={() => setDraft({ ...draft, [key]: color })}/>
          )}</div>
        </div>
      ))}</div></fieldset>
      <TypographyControls value={draft.fonts} onChange={fonts => setDraft({ ...draft, fonts })} label="テーマの本文フォント"/>
      <div className="theme-live-preview" style={{ fontFamily: fonts.body, background: preview.colors.paper, color: preview.colors.text, borderColor: preview.colors.border }}><b style={{ fontFamily: fonts.chapter, color: preview.colors.chapter }}>第一章　霧の港</b><strong style={{ fontFamily: fonts.heading, color: preview.colors.heading }}>見出しのサンプル</strong><p>沖合に、小さな灯りが揺れている。<br/><b style={{ fontFamily: fonts.dialogue }}>船長</b>「あれが灯台だ」</p><div className="theme-block-samples">
          <span style={{ background: preview.colors.quote, color: preview.colors.quoteText }}>共有情報：灯台へ来てください。</span>
          <span style={{ background: preview.colors.note, color: preview.colors.noteText }}><small style={{ color: preview.colors.noteMuted }}>GMメモ</small>手紙の差出人は、もういない。</span>
          <span style={{ background: preview.colors.code, color: preview.colors.codeText, fontFamily: 'Consolas, monospace' }}>CCB&lt;=50 【目星】</span>
        </div></div>
      <p>保存・選択するとテーマのフォントを適用します。本文色と補助色は自動で決まります。見出しとアクセント、枠の文字は読みやすい明暗に調整します。</p>
      {error && <p role="alert" className="theme-studio-error">{error}</p>}
      <div className="theme-studio-actions"><button type="button" onClick={save}>テーマを保存</button><button type="button" onClick={() => setDraft(null)}>キャンセル</button>{selectedCustom && <button type="button" onClick={remove}>このテーマを削除</button>}</div>
    </div>}
  </fieldset>;
}
export function FontSizeControl({ value, onChange, label = '本文の文字サイズ', min = 12, max = 28, unit = 'px' }) {
  return <label className="size-control"><span>{label}<output>{value}{unit}</output></span><input type="range" min={min} max={max} step="1" value={value} aria-label={label} onChange={event => onChange(Number(event.target.value))}/><span className="range-labels"><small>{min}{unit}</small><small>{max}{unit}</small></span></label>;
}
let fontCache = null, fontRequest = null;
async function localFonts(refresh = false) {
  if (fontCache && !refresh) return fontCache;
  if (fontRequest && !refresh) return fontRequest;
  fontRequest = (async () => {
    if (typeof globalThis.queryLocalFonts !== 'function') throw new Error('unsupported');
    const entries = await globalThis.queryLocalFonts();
    return [...new Set(entries.map(font => String(font.family || '').trim()).filter(font => font && normalizeFontFamily(font) === font))].sort((a, b) => a.localeCompare(b, 'ja'));
  })();
  try { fontCache = await fontRequest; return fontCache; } finally { fontRequest = null; }
}
export function FontFamilyControl({ value = 'system', onChange, label = '本文と見出しのフォント', bodyOption = false, compact = false }) {
  const [fonts, setFonts] = useState([]), [state, setState] = useState('loading');
  async function load(refresh = false) {
    setState('loading');
    try {
      const families = await localFonts(refresh);
      setFonts(families); setState(families.length ? 'ready' : 'empty');
    } catch { setFonts([]); setState('unavailable'); }
  }
  useEffect(() => { load(); }, []);
  const options = value !== 'system' && value !== 'body' && !fonts.includes(value) ? [value, ...fonts] : fonts;
  return <div className={`font-family-control ${compact ? 'compact' : ''}`}><label>{label}<select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>{bodyOption && <option value="body">本文と同じ</option>}<option value="system">テーマ標準</option>{options.map(font => <option key={font} value={font}>{font}</option>)}</select></label>{!compact && <div><small>{state === 'loading' ? 'インストール済みフォントを確認中…' : state === 'ready' ? `${fonts.length}種類のフォントを利用できます` : 'フォント一覧を取得できません。テーマ標準を利用できます。'}</small><button type="button" className="icon-button" title="フォント一覧を再読み込み" aria-label="フォント一覧を再読み込み" onClick={() => load(true)}><RefreshCw size={14}/></button></div>}</div>;
}
export function TypographyControls({ value, onChange, label = '本文と見出しのフォント' }) {
  return <div className="typography-controls"><FontFamilyControl value={value.fontFamily} onChange={fontFamily => onChange({ ...value, fontFamily })} label={label}/><label className="font-details-toggle"><span><strong>要素ごとに設定</strong><small>見出し・章・セリフの話者名を個別に選びます</small></span><input type="checkbox" role="switch" aria-label="フォントの詳細設定" checked={value.fontAdvanced === true} onChange={event => onChange({ ...value, fontAdvanced: event.target.checked })}/></label>{value.fontAdvanced && <div className="font-details"><FontFamilyControl compact bodyOption label="見出し（H1〜H6）" value={value.headingFontFamily} onChange={headingFontFamily => onChange({ ...value, headingFontFamily })}/><FontFamilyControl compact bodyOption label="章" value={value.chapterFontFamily} onChange={chapterFontFamily => onChange({ ...value, chapterFontFamily })}/><FontFamilyControl compact bodyOption label="セリフの話者名" value={value.dialogueFontFamily} onChange={dialogueFontFamily => onChange({ ...value, dialogueFontFamily })}/></div>}</div>;
}
export default function Appearance({ value, onChange, outlineCollapsed = false, onOutlineCollapsed }) {
  return <div className="appearance-settings"><p className="modal-description">変更はすぐに画面へ反映し、この端末に保存します。</p>
    <ThemePicker settings={value} value={value.theme} onChange={(theme, fonts) => onChange({ ...value, ...fonts, theme })}/>
    <TypographyControls value={value} onChange={onChange}/>
    <FontSizeControl value={value.fontSize} onChange={fontSize => onChange({ ...value, fontSize })}/>
    <FontSizeControl label="メニュー・目次の文字サイズ" value={value.uiScale} min={70} max={125} unit="%" onChange={uiScale => onChange({ ...value, uiScale })}/>
    {onOutlineCollapsed && <fieldset className="outline-default"><legend>シナリオを開いたときの目次</legend><div>{[[false, 'すべて開く'], [true, 'すべて閉じる']].map(([collapsed, label]) =>
      <button key={label} type="button" aria-pressed={outlineCollapsed === collapsed} aria-label={`目次の初期表示：${label}`} onClick={() => onOutlineCollapsed(collapsed)}>{label}</button>)}</div></fieldset>}
    <TypingSettings/>
    <div className="appearance-sample" style={{ fontSize: `${value.fontSize}px` }}><strong className="sample-heading">霧の向こうに、物語がある。</strong><span className="sample-chapter">第一章　灯台へ</span><p>探索者たちは、一通の手紙を手がかりに灯台へ向かう。</p><div className="sample-dialogue"><b>渡し守</b><span>今夜は舟を出せないよ。霧が岸を隠してしまった。</span></div><aside>GM MEMO<br/>ここに、進行のためのメモを。</aside></div>
    <button className="reset-appearance" onClick={() => { onChange(defaultAppearance); onOutlineCollapsed?.(false); setTypingSettings(typingDefaults); }}><RotateCcw size={15}/>標準設定に戻す</button>
  </div>;
}
