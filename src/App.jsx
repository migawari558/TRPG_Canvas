import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Feather, PanelLeftClose, StickyNote, X } from 'lucide-react';
import { api, isDesktop } from './api.js';
import { desktopThemeVariables } from './desktop-themes.mjs';
import { exportHtml } from './export.mjs';
import { writeFlowScene } from './flow-model.mjs';
import { newDocument, sampleDocument, outline, moveSection, characterCount } from './model.mjs';
import { defaultAppearance, normalizeAppearance, normalizeDesign, readPreference, isDarkTheme } from './themes.mjs';
import Appearance from './Appearance.jsx';
import Dashboard from './Dashboard.jsx';
import ScenarioEditor from './Editor.jsx';
import ExportDialog from './ExportDialog.jsx';
import Flow from './Flow.jsx';
import NewScenario from './NewScenario.jsx';
import Outline from './Outline.jsx';
import WritingNotes from './WritingNotes.jsx';
import AppRail from './desktop/AppRail.jsx';
import DeleteDialog from './desktop/DeleteDialog.jsx';
import { DocumentHeader, StatusBar, ViewTabs } from './desktop/DocumentParts.jsx';
import HelpDialog from './desktop/HelpDialog.jsx';
import Modal from './desktop/Modal.jsx';
import SettingsDialog from './desktop/SettingsDialog.jsx';
import Topbar from './desktop/Topbar.jsx';
import { useAppUpdate } from './desktop/useAppUpdate.js';
import { useSavedPreference } from './desktop/useSavedPreference.js';
import { useScenarioDocument } from './desktop/useScenarioDocument.js';

function readNotesWidth() {
  return Math.max(190, Math.min(520, Number(readPreference('trpg-writing-notes-width', 260)) || 260));
}
function readExportDesign() {
  const stored = readPreference('trpg-export-design', null);
  return stored ? normalizeDesign(stored) : null;
}
const focusOutlineSwitch = () => document.querySelector('.outline-switch')?.focus();

export default function App() {
  const [documents, setDocuments] = useState([]), [workspace, setWorkspace] = useState('');
  const [screen, setScreen] = useState('document'), [view, setView] = useState('editor'), [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null), [deleteError, setDeleteError] = useState('');
  const [sidebar, setSidebar] = useState(true), [notesOpen, setNotesOpen] = useState(true);
  const [toolbarContainer, setToolbarContainer] = useState(null);
  const [activeHeading, setActiveHeading] = useState(0);
  const [topUiCollapsed, setTopUiCollapsed] = useState(() => readPreference('trpg-top-ui-collapsed', false) === true);
  const [appearance, setAppearance] = useState(() => normalizeAppearance(readPreference('trpg-appearance', defaultAppearance)));
  const [notesWidth, setNotesWidth] = useState(readNotesWidth);
  const [exportDesign, setExportDesign] = useState(readExportDesign);
  const fileInput = useRef(null);
  const update = useAppUpdate(modal === 'settings');
  const {
    doc, docRef, saveState, editor, editorContent, loadGeneration,
    install, persist, updateDoc, updateEditor, onReady, forget, hasUnsavedChanges,
  } = useScenarioDocument({ onError: setError });

  const onDashboard = screen === 'dashboard';
  const notify = text => setToast(text);
  const closeModal = () => setModal(null);

  useSavedPreference('trpg-appearance', appearance, setError, '表示設定を保存できませんでした');
  useSavedPreference('trpg-export-design', exportDesign, setError, '書き出し設定を保存できませんでした');
  useSavedPreference('trpg-writing-notes-width', Math.round(notesWidth), setError, '執筆メモの幅を保存できませんでした');
  useSavedPreference('trpg-top-ui-collapsed', topUiCollapsed, setError, '上部UIの表示設定を保存できませんでした');

  useEffect(() => {
    const refresh = event => {
      const replace = current => current?.theme === event.detail?.removedId ? { ...current, theme: event.detail.baseId } : current;
      setAppearance(current => normalizeAppearance(replace(current)));
      setExportDesign(current => current ? normalizeDesign(replace(current)) : null);
    };
    window.addEventListener('trpg-custom-themes-change', refresh);
    return () => window.removeEventListener('trpg-custom-themes-change', refresh);
  }, []);

  const refreshList = useCallback(async () => {
    const result = await api.list();
    setDocuments(result.documents);
    if (result.errors.length) setError(`読み込めないファイル: ${result.errors.join('、')}。元ファイルは保持しています。`);
    return result.documents;
  }, []);

  useEffect(() => {
    async function openLibrary() {
      setWorkspace((await api.info()).folder);
      const list = await refreshList();
      if (list.length) install(await api.load(list[0].id));
      else if (!localStorage.getItem('trpg-library-initialized')) {
        install(await api.save(sampleDocument(), null));
        await refreshList();
      } else setScreen('dashboard');
      localStorage.setItem('trpg-library-initialized', 'true');
    }
    openLibrary().catch(e => setError(e.message));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const saveShortcut = event => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      event.preventDefault();
      persist().then(() => notify('保存しました')).catch(() => {});
    };
    const beforeUnload = event => {
      if (hasUnsavedChanges()) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('keydown', saveShortcut);
    window.addEventListener('beforeunload', beforeUnload);
    // The window stays open when saving fails.
    const removeCloseHandler = window.canvas?.onClose(async () => {
      try { await persist(); window.canvas.finishClose(); } catch {}
    });
    return () => {
      window.removeEventListener('keydown', saveShortcut);
      window.removeEventListener('beforeunload', beforeUnload);
      removeCloseHandler?.();
    };
  }, [persist, hasUnsavedChanges]);

  async function run(action) {
    setBusy(true);
    try { await action(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function openDocument(id) {
    await persist();
    install(await api.load(id));
    setActiveHeading(0); setScreen('document');
  }
  async function createDocument(title, body, info) {
    await persist();
    install(await api.save(newDocument(title, body, info), null));
    await refreshList();
    setView('editor'); setScreen('document');
  }
  async function showDashboard() {
    await persist();
    await refreshList();
    setScreen('dashboard');
  }
  async function importFile() {
    if (!isDesktop) { fileInput.current.click(); return; }
    const imported = await api.importMarkdown();
    if (imported) await createDocument(imported.title, imported.markdown);
  }
  async function chooseFolder() {
    await persist();
    const result = await api.chooseFolder();
    if (!result) return;
    setWorkspace(result.folder);
    const list = await refreshList();
    if (list.length) install(await api.load(list[0].id));
    else {
      install(await api.save({ ...(docRef.current || newDocument()), id: newDocument().id }, null));
      await refreshList();
    }
    notify('保存先を変更しました');
  }
  async function prepareDelete(id) {
    await persist();
    const target = await api.load(id);
    setDeleteError(''); setDeleteTarget({ id, title: target.doc.title, revision: target.revision }); setModal('delete');
  }
  async function deleteScenario() {
    if (!deleteTarget) return;
    await persist();
    await api.remove(deleteTarget.id, deleteTarget.revision);
    forget(deleteTarget.id);
    setScreen('dashboard'); closeModal(); setDeleteTarget(null);
    await refreshList();
    notify(isDesktop ? 'シナリオをゴミ箱へ移しました' : 'シナリオを削除しました');
  }
  async function confirmDelete() {
    try { await deleteScenario(); } catch (e) { setDeleteError(e.message); }
  }
  async function exportContent(format, scenario, options) {
    if (format === 'md') return scenario.markdown;
    if (format === 'docx') return (await import('./docx-export.mjs')).exportDocx(scenario, options);
    return exportHtml(scenario, { ...options, printPreview: format === 'pdf' && !window.canvas });
  }
  async function exportFile(format, options) {
    await persist();
    const latest = docRef.current;
    const content = await exportContent(format, latest, options);
    const path = await api.export(format, latest.title, content, format === 'pdf' ? options.pdfPageSize : undefined);
    if (path) { closeModal(); notify(`${format.toUpperCase()}を書き出しました`); }
  }
  async function createFromDialog(info) {
    setBusy(true);
    try { await createDocument(info.title, '', info); closeModal(); } finally { setBusy(false); }
  }
  function importSelectedFile(event) {
    const file = event.target.files[0];
    if (file) run(async () => createDocument(file.name.replace(/\.[^.]+$/, ''), await file.text()));
    event.target.value = '';
  }

  const headings = useMemo(() => outline(editorContent || doc?.content), [editorContent, doc?.content]);
  const wordCount = useMemo(() => characterCount({ content: editorContent || doc?.content, markdown: doc?.markdown }), [editorContent, doc?.content, doc?.markdown]);
  const updateFlow = useCallback(flow => updateDoc({ flow }), [updateDoc]);

  function navigateHeading(item) {
    if (!editor || editor.isDestroyed) return;
    const current = outline(editor.getJSON()).find(heading => item.id ? heading.id === item.id : heading.index === item.index);
    if (!current) { notify('対応する見出しが見つかりません'); return; }
    setView('editor'); setActiveHeading(current.id);
    requestAnimationFrame(() => {
      if (editor.isDestroyed) return;
      editor.chain().focus().setTextSelection(current.pos + 1).run();
      const element = editor.view.dom.children[current.index];
      element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      element?.animate([{ backgroundColor: '#dfeccf' }, { backgroundColor: 'transparent' }], { duration: 1400 });
    });
  }
  function reorder(item, direction) {
    if (!editor) return;
    const current = editor.getJSON(), next = moveSection(current, item.index, direction);
    if (next !== current) { editor.chain().focus().setContent(next, true).run(); setActiveHeading(item.id); }
  }
  function writeScene(nodeId) {
    if (!editor || editor.isDestroyed) return;
    const result = writeFlowScene(editor.getJSON(), docRef.current.flow, nodeId);
    if (!result) return;
    if (result.created) {
      editor.commands.setContent(result.content, true);
      updateDoc({ flow: result.flow });
    }
    const heading = outline(editor.getJSON()).find(item => item.id === result.headingId);
    navigateHeading(heading);
    if (result.created) requestAnimationFrame(() => {
      if (!editor.isDestroyed) editor.chain().focus().setTextSelection(heading.pos + editor.state.doc.child(heading.index).nodeSize + 1).run();
    });
  }

  const renderOutline = () => <aside id="scenario-outline" className="sidebar" hidden={!sidebar} onKeyDown={event => { if (event.key === 'Escape') { setSidebar(false); focusOutlineSwitch(); } }}>
    <Outline key={doc.id} headings={headings} content={editorContent} activeHeading={activeHeading} onNavigate={navigateHeading} onReorder={reorder} flow={doc.flow} onShowFlow={() => setView('flow')} headerAction={
      <button className="outline-panel-close" aria-label="目次を閉じる" title="目次を閉じる" onClick={() => { setSidebar(false); requestAnimationFrame(focusOutlineSwitch); }}><PanelLeftClose size={18}/></button>
    }/>
  </aside>;

  const renderLoading = () => <div className="loading">
    <Feather size={32}/>
    <p>{error ? '読み込みに失敗しました。保存先やファイルを確認してください。' : '読み込み中…'}</p>
    {error && <button onClick={() => location.reload()}>再試行</button>}
  </div>;

  const renderDocument = () => <>
    <DocumentHeader doc={doc} wordCount={wordCount} headingCount={headings.length} onChange={updateDoc}/>
    <div className="document-stage">
      <ViewTabs view={view} onView={setView} nodeCount={doc.flow.nodes.length} outlineOpen={sidebar} onOpenOutline={() => setSidebar(true)} toolbarRef={setToolbarContainer}/>
      <button className={`notes-toggle ${notesOpen ? 'open' : ''}`} aria-pressed={notesOpen} onClick={() => setNotesOpen(!notesOpen)}><StickyNote size={15}/>執筆メモ</button>
      <div className="work-area">
        <div className={`editor-area ${view !== 'editor' ? 'hidden' : ''}`}>
          <ScenarioEditor toolbarContainer={view === 'editor' ? toolbarContainer : null} key={`${doc.id}-${loadGeneration}`} doc={doc} onChange={updateDoc} onEdit={updateEditor} onReady={onReady}/>
        </div>
        {view === 'flow' && <Flow key={doc.id} onWrite={writeScene} flow={doc.flow} headings={headings} onNavigate={navigateHeading} onChange={updateFlow}/>}
        {notesOpen && <WritingNotes value={doc.writingNotes || ''} onChange={writingNotes => updateDoc({ writingNotes })} width={notesWidth} onWidth={setNotesWidth} headerAction={
          <button className="notes-close icon-button" aria-label="執筆メモを閉じる" title="執筆メモを閉じる" onClick={() => setNotesOpen(false)}><X size={16}/></button>
        }/>}
      </div>
    </div>
    <StatusBar view={view} flow={doc.flow}/>
  </>;

  const renderDashboard = () => <Dashboard onDelete={id => run(() => prepareDelete(id))} documents={documents} workspace={workspace} busy={busy} onOpen={id => run(() => openDocument(id))} onCreate={() => setModal('create')} onImport={() => run(importFile)} onRefresh={() => run(showDashboard)}/>;

  const appStyle = {
    ...desktopThemeVariables(appearance.theme, appearance),
    colorScheme: isDarkTheme(appearance.theme) ? 'dark' : 'light',
    '--editor-font-size': `${appearance.fontSize}px`,
    '--ui-scale': appearance.uiScale / 100,
  };
  return <div className={`app ${sidebar && screen === 'document' && doc ? '' : 'sidebar-hidden'} ${topUiCollapsed ? 'top-ui-collapsed' : ''}`} data-theme={appearance.theme} style={appStyle}>
    <AppRail onDashboard={onDashboard} busy={busy} onShowDashboard={() => run(showDashboard)} onImport={() => run(importFile)} onSettings={() => setModal('settings')} onHelp={() => setModal('help')}/>
    {screen === 'document' && doc && renderOutline()}
    <main className="main">
      <Topbar doc={doc} onDashboard={onDashboard} busy={busy} saveState={saveState} collapsed={topUiCollapsed} onToggleCollapsed={() => setTopUiCollapsed(value => !value)} onShowDashboard={() => run(showDashboard)} onAppearance={() => setModal('appearance')} onExport={() => setModal('export')}/>
      {error && <div className="error-banner" role="alert"><AlertCircle size={17}/><span>{error}</span><button className="icon-button" aria-label="エラーを閉じる" onClick={() => setError('')}><X size={16}/></button></div>}
      {onDashboard ? renderDashboard() : doc ? renderDocument() : renderLoading()}
    </main>
    {modal === 'create' && <Modal title="新しいシナリオ" onClose={() => !busy && closeModal()}><NewScenario busy={busy} onCancel={closeModal} onCreate={createFromDialog}/></Modal>}
    {modal === 'delete' && deleteTarget && <DeleteDialog title={deleteTarget.title} error={deleteError} busy={busy} onClose={closeModal} onConfirm={() => run(confirmDelete)}/>}
    {modal === 'appearance' && <Modal title="表示設定" onClose={closeModal}><Appearance value={appearance} onChange={setAppearance}/></Modal>}
    {modal === 'export' && <Modal className="export-modal" title="書き出し" onClose={() => !busy && closeModal()}><ExportDialog doc={doc} appearance={appearance} design={exportDesign || appearance} onDesign={setExportDesign} busy={busy} onExport={(format, options) => run(() => exportFile(format, options))}/></Modal>}
    {modal === 'settings' && <SettingsDialog workspace={workspace} busy={busy} update={update} onChooseFolder={() => run(chooseFolder)} onClose={closeModal}/>}
    {modal === 'help' && <HelpDialog onClose={closeModal}/>}
    <input type="file" accept=".md,.markdown,.txt" ref={fileInput} className="hidden" onChange={importSelectedFile}/>
    {toast && <div className="toast" role="status"><Check size={17}/>{toast}</div>}
  </div>;
}
