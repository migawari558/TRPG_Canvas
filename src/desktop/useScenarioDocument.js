import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { decodeContent, encodeContent } from '../inline-tokens.mjs';

const AUTOSAVE_DELAY = 650;
const DERIVED_CONTENT_DELAY = 220;

// Owns the open scenario: its editor, unsaved changes, and the save queue.
// Refs hold the latest values so that queued saves never use a stale render.
export function useScenarioDocument({ onError }) {
  const [doc, setDoc] = useState(null);
  const [saveState, setSaveState] = useState('saved');
  const [editor, setEditor] = useState(null);
  const [editorContent, setEditorContent] = useState(null);
  const [loadGeneration, setLoadGeneration] = useState(0);
  const docRef = useRef(null), revisions = useRef({});
  const changeVersion = useRef(0), savedVersion = useRef(0), queue = useRef(Promise.resolve());
  const editorRef = useRef(null), serializeMarkdown = useRef(null);
  const autosaveTimer = useRef(null), derivedTimer = useRef(null);

  const install = useCallback(result => {
    clearTimeout(autosaveTimer.current); clearTimeout(derivedTimer.current);
    docRef.current = result.doc;
    revisions.current[result.doc.id] = result.revision;
    changeVersion.current++; savedVersion.current = changeVersion.current;
    setDoc(result.doc); setEditorContent(result.doc.content || null);
    setLoadGeneration(value => value + 1); setSaveState('saved');
  }, []);

  const persist = useCallback(options => {
    // Saving, closing and switching take in what is still being typed; autosave leaves
    // those fields alone, so that Esc can still cancel them.
    if (!options?.autosave) window.dispatchEvent(new Event('trpg-flush-drafts'));
    clearTimeout(autosaveTimer.current);
    const next = queue.current.catch(() => {}).then(async () => {
      let snapshot = docRef.current;
      if (!snapshot || changeVersion.current === savedVersion.current) return;
      const activeEditor = editorRef.current;
      if (activeEditor && !activeEditor.isDestroyed && serializeMarkdown.current) {
        // The saved form never contains the in-memory chip nodes.
        const content = encodeContent(activeEditor.getJSON()), markdown = serializeMarkdown.current();
        if (snapshot.content !== content || snapshot.markdown !== markdown) {
          snapshot = { ...snapshot, content, markdown };
          docRef.current = snapshot; setDoc(snapshot);
        }
      }
      const savingVersion = changeVersion.current;
      setSaveState('saving');
      try {
        const result = await api.save(snapshot, revisions.current[snapshot.id]);
        revisions.current[result.doc.id] = result.revision;
        if (result.conflict) {
          const current = { ...docRef.current, id: result.doc.id, title: result.doc.title };
          docRef.current = current; setDoc(current);
          onError('別の変更を検知しました。編集内容は「競合コピー」として保存しました。元のシナリオと比較してください。');
        }
        savedVersion.current = savingVersion;
        setSaveState(changeVersion.current === savingVersion ? 'saved' : 'dirty');
      } catch (error) {
        setSaveState('error'); onError(`保存できませんでした: ${error.message}`);
        throw error;
      }
    });
    queue.current = next;
    return next;
  }, [onError]);

  const schedulePersist = useCallback(() => {
    clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => persist({ autosave: true }).catch(() => {}), AUTOSAVE_DELAY);
  }, [persist]);

  const updateDoc = useCallback(patch => {
    if (!docRef.current) return;
    if (patch.content) patch = { ...patch, content: encodeContent(patch.content) };
    const next = { ...docRef.current, ...patch, updatedAt: new Date().toISOString() };
    docRef.current = next; changeVersion.current++;
    setDoc(next); setSaveState('dirty');
    if (patch.content) setEditorContent(decodeContent(patch.content));
    schedulePersist();
  }, [schedulePersist]);

  // Typing only marks the document as changed. Reading the whole manuscript is
  // delayed so that long scenarios stay responsive.
  const updateEditor = useCallback(instance => {
    if (!docRef.current) return;
    docRef.current = { ...docRef.current, updatedAt: new Date().toISOString() };
    changeVersion.current++; setSaveState('dirty');
    clearTimeout(derivedTimer.current);
    derivedTimer.current = setTimeout(() => {
      if (!instance.isDestroyed && instance === editorRef.current) setEditorContent(instance.getJSON());
    }, DERIVED_CONTENT_DELAY);
    schedulePersist();
  }, [schedulePersist]);

  function onReady(instance, serializer) {
    editorRef.current = instance; serializeMarkdown.current = serializer;
    setEditor(instance);
    if (instance) setEditorContent(instance.getJSON());
  }

  // Call after the scenario's file has been removed.
  function forget(id) {
    if (docRef.current?.id === id) {
      docRef.current = null;
      changeVersion.current++; savedVersion.current = changeVersion.current;
      setDoc(null); setEditorContent(null); setEditor(null); setSaveState('saved');
    }
    delete revisions.current[id];
  }

  const hasUnsavedChanges = useCallback(() => !!docRef.current && changeVersion.current !== savedVersion.current, []);
  useEffect(() => () => { clearTimeout(autosaveTimer.current); clearTimeout(derivedTimer.current); }, []);

  return { doc, docRef, saveState, editor, editorContent, loadGeneration, install, persist, updateDoc, updateEditor, onReady, forget, hasUnsavedChanges };
}
