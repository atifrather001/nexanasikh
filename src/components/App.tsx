import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { Note, TranslitTarget } from '../types';
import type { EditorApi } from './Editor';
import { StoreProvider, useStore } from '../store/StoreProvider';
import { mergeSettings } from '../lib/settings';
import { applyTheme, resolveColorMode, PAPER_PALETTE } from '../lib/themes';
import { keyEventToCommand, isTypingTarget } from '../lib/keymap';
import { resolveDirection } from '../lib/direction';
import { withoutHighlightTags } from '../lib/highlight';
import { loadUrduEngine, normalizeKey } from '../lib/transliterate';
import { buildDocumentHtml } from '../lib/htmlDoc';
import { collectFontEmbedMap } from '../lib/exportFonts';
import TitleBar from './TitleBar';
import NotesSidebar from './NotesSidebar';
import Editor from './Editor';
import Preview from './Preview';
import FormatSidebar from './FormatSidebar';
import AboutDialog from './AboutDialog';
import SettingsDialog from './SettingsDialog';
import StatusBar from './StatusBar';

const REPO_URL = 'https://github.com/atifrather001/nexanasikh';

const WELCOME_TITLE = 'Welcome to Nexanasikh';

const WELCOME_BODY = [
  '# خوش آمدید — Welcome to Nexanasikh',
  '',
  'Nexanasikh is a private, local-first Markdown writing studio for **Urdu**, **Arabic** and other right-to-left languages.',
  '',
  '## Type in Roman, write in Urdu',
  '',
  'Start typing with your English keyboard — try `mein`, `aap kaise hain`, `salam`, `shukriya` or `kitab`.',
  '',
  'Press **Space** to accept the first suggestion, or use the arrow keys and **Tab** to choose another. **Backspace** straight afterwards brings back what you typed. Change the target to Arabic in **Settings** to get Arabic suggestions.',
  '',
  '## Everything you need',
  '',
  '- Markdown shown as you write: type `**bold**` or `# heading`, or use the **Format** sidebar',
  '- Live preview with the Bulaq, Furja, Layla, Tabriz and Classic themes',
  '- Export to **PDF**, **HTML** or **Microsoft Word (.docx)**',
  '- Live word, character, letter, sentence and line statistics',
  '- Night mode and 18 colour themes — pick yours in Settings',
  '',
  '> Ink is the only thing that can turn a thought into a home.',
  '',
  '### Quick tips',
  '',
  '1. `Cmd/Ctrl + R` toggles the live preview.',
  '2. `Cmd/Ctrl + T` toggles the Format sidebar.',
  '3. `Cmd/Ctrl + ,` opens Settings; use the gear at the top right.',
  '',
  'Happy writing!',
].join('\n');

/** Top-level application component: provider + state that belongs to dialogs. */
export default function App() {
  const api = (window as any).nexa;
  const [dialog, setDialog] = useState<'about' | 'settings' | null>(null);

  return (
    <StoreProvider api={api}>
      <Shell api={api} dialog={dialog} setDialog={setDialog} />
    </StoreProvider>
  );
}

function Shell({
  api,
  dialog,
  setDialog,
}: {
  api: any;
  dialog: 'about' | 'settings' | null;
  setDialog: (d: 'about' | 'settings' | null) => void;
}) {
  const store = useStore();
  const storeRef = useRef(store);
  storeRef.current = store;
  const editorRef = useRef<EditorApi | null>(null);
  const initRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isMaximized, setIsMaximized] = useState(false);

  // ---------- initial boot ----------
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    void (async () => {
      try {
        const info = await api.app.info();
        document.title = `${info.name} ${info.version}`;
        await store.reloadSettings();
        const raw = await api.settings.get();
        const loaded = mergeSettings(raw);
        let notes: Note[] = await api.notes.list();
        if (notes.length === 0) {
          const created = await api.notes.create({
            title: WELCOME_TITLE,
            content: WELCOME_BODY,
          });
          notes = [created];
        }
        store.setNotes(notes);
        store.setLoading(false);
        const lastId = loaded.lastNoteId;
        const chosen = notes.find((n) => n.id === lastId && !n.deleted) || notes.find((n) => !n.deleted) || notes[0];
        store.setActiveNote(chosen.id);
      } catch (error) {
        store.setError(error instanceof Error ? error.message : String(error));
        store.setLoading(false);
      }
    })();
  }, []);

  // ---------- Roman Urdu reader ----------
  useEffect(() => {
    // The built-in word lists cover the moment before it's ready.
    window.nexa.language.read().then(loadUrduEngine).catch((error) => {
      console.error('Roman Urdu data could not be loaded', error);
    });
  }, []);

  // ---------- theme application ----------
  useLayoutEffect(() => {
    const apply = () => {
      applyTheme(store.settings.theme, resolveColorMode(store.settings.appearance));
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (storeRef.current.settings.appearance === 'system') apply();
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [store.settings.theme, store.settings.appearance]);

  // ---------- sync status + events ----------
  useEffect(() => {
    let disposed = false;
    const offStatus = api.sync.onStatus((status: any) => {
      if (!disposed) storeRef.current.setSyncStatus(status);
    });
    void api.sync.status().then((status: any) => {
      if (!disposed && status) storeRef.current.setSyncStatus(status);
    });
    const offChanged = api.sync.onNotesChanged(async () => {
      try {
        const list: Note[] = await api.notes.list();
        if (!disposed) storeRef.current.setNotes(list);
      } catch {
        // ignore transient sync refresh errors
      }
    });
    const offOpened = api.app.onOpenedNote((id: string) => {
      void api.notes.list().then((list: Note[]) => {
        storeRef.current.setNotes(list);
        storeRef.current.setActiveNote(id);
      });
    });
    const offMax = api.window.onMaximized((value: boolean) => setIsMaximized(value));
    return () => {
      disposed = true;
      offStatus?.();
      offChanged?.();
      offOpened?.();
      offMax?.();
    };
  }, []);

  // ---------- persistence helpers ----------
  const schedulePersist = useCallback(
    (note: Note) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        void api.notes.save(note);
      }, 350);
    },
    [api],
  );

  const flushPersist = useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const s = storeRef.current;
    const active = s.notes.find((n) => n.id === s.activeNoteId);
    if (active) void api.notes.save(active);
  }, [api]);

  // ---------- note operations ----------
  const handleContentChange = useCallback((content: string) => {
    const s = storeRef.current;
    const active = s.notes.find((n) => n.id === s.activeNoteId);
    if (!active) return;
    const next = { ...active, content };
    s.upsertNote(next);
    schedulePersist(next);
  }, [schedulePersist]);

  const handleTitleChange = useCallback((title: string) => {
    const s = storeRef.current;
    const active = s.notes.find((n) => n.id === s.activeNoteId);
    if (!active) return;
    const next = { ...active, title };
    s.upsertNote(next);
    schedulePersist(next);
  }, [schedulePersist]);

  const openNote = useCallback((note: Note) => {
    flushPersist();
    storeRef.current.setActiveNote(note.id);
  }, [flushPersist]);

  const createNote = useCallback(async () => {
    flushPersist();
    const note: Note = await api.notes.create({ title: 'Untitled', content: '' });
    const s = storeRef.current;
    s.upsertNote(note);
    s.setActiveNote(note.id);
  }, [api, flushPersist]);

  const saveAsNote = useCallback(async () => {
    flushPersist();
    const s = storeRef.current;
    const active = s.notes.find((n) => n.id === s.activeNoteId);
    if (!active) return;
    const newTitle = window.prompt('Save as new note title:', active.title || 'Untitled');
    if (!newTitle || newTitle.trim() === '') return;
    const note: Note = await api.notes.create({
      title: newTitle.trim(),
      content: active.content,
    });
    s.upsertNote(note);
    s.setActiveNote(note.id);
  }, [api, flushPersist]);


  const learnTransliteration = useCallback(
    (target: TranslitTarget, word: string, candidate: string) => {
      const s = storeRef.current;
      const learned = s.settings.learnedTransliterations || { urdu: {}, arabic: {}, hebrew: {} };
      void s.setSettings({
        learnedTransliterations: {
          ...learned,
          [target]: { ...(learned[target] || {}), [normalizeKey(word)]: candidate },
        },
      });
    },
    [],
  );

  const deleteNote = useCallback((id: string) => {
    void api.notes.delete(id);
    const s = storeRef.current;
    s.removeNote(id);
    if (s.activeNoteId === id) {
      const remaining = s.notes.filter((n) => n.id !== id && !n.deleted);
      s.setActiveNote(remaining.length ? remaining[0].id : null);
    }
  }, [api]);

  // ---------- exports ----------
  const exportCurrent = useCallback(async (format: 'pdf' | 'html' | 'docx' | 'md' | 'print') => {
    const s = storeRef.current;
    const note = s.notes.find((n) => n.id === s.activeNoteId);
    if (!note) return;
    const settings = s.settings;
    const safeName = (note.title || 'Nexanasikh').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 70) || 'Nexanasikh';
    const direction = resolveDirection(withoutHighlightTags(note.content || ''), settings.writingDirection);

    if (format === 'docx') {
      await api.export.docx({
        content: note.content || '',
        title: note.title || 'Untitled',
        suggestedName: `${safeName}.docx`,
        direction,
      });
      return;
    }
    if (format === 'md') {
      await api.notes.exportFile({
        content: note.content || '',
        suggestedName: `${safeName}.md`,
        filters: [{ name: 'Markdown', extensions: ['md'] }],
      });
      return;
    }

    const previewTheme = settings.previewTheme || 'Bulaq';
    const embed = await collectFontEmbedMap(previewTheme);
    const html = buildDocumentHtml({
      title: note.title || 'Untitled',
      markdown: note.content || '',
      previewTheme,
      customCSS: settings.customCSS || null,
      palette: PAPER_PALETTE,
      mode: 'light',
      direction,
      numerals: settings.numerals || 'western',
      fontEmbed: embed,
      forExport: true,
    });
    if (format === 'pdf') {
      await api.export.pdf({ html, suggestedName: `${safeName}.pdf` });
    } else if (format === 'html') {
      await api.notes.exportFile({
        content: html,
        suggestedName: `${safeName}.html`,
        filters: [{ name: 'HTML', extensions: ['html'] }],
      });
    } else if (format === 'print') {
      await api.export.print({ html });
    }
  }, [api]);

  // ---------- command dispatcher ----------
  const runCommand = useCallback((id: string) => {
    const s = storeRef.current;
    const editor = editorRef.current;
    switch (id) {
      case 'app.settings':
        setDialog('settings');
        return;
      case 'app.about':
      case 'app.help':
      case 'app.licenses':
      case 'app.shortcuts':
        setDialog('about');
        return;
      case 'app.github':
        void api.app.openExternal(REPO_URL);
        return;
      case 'app.reportIssue':
        void api.app.openExternal(`${REPO_URL}/issues`);
        return;
      case 'file.new':
        void createNote();
        return;
      case 'file.open':
        void (async () => {
          const files: string[] = await api.dialog.pickFiles({
            filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }],
            multi: true,
          });
          if (files.length) {
            const imported: Note[] = await api.notes.importFiles(files);
            if (imported.length) {
              const current = storeRef.current;
              current.setNotes([...current.notes, ...imported]);
              current.setActiveNote(imported[0].id);
            }
          }
        })();
        return;
      case 'file.save':
        flushPersist();
        return;
      case 'file.export.pdf':
        void exportCurrent('pdf');
        return;
      case 'file.export.html':
        void exportCurrent('html');
        return;
      case 'file.export.docx':
        void exportCurrent('docx');
        return;
      case 'file.export.md':
        void exportCurrent('md');
        return;
      case 'file.print':
        void exportCurrent('print');
        return;
      case 'edit.undo':
        editor?.undo();
        return;
      case 'edit.redo':
        editor?.redo();
        return;
      case 'edit.find':
      case 'edit.replace':
        editor?.find();
        return;
      case 'edit.findNext':
      case 'edit.findPrevious':
        editor?.find();
        return;
      case 'edit.cut':
        void api.edit.role('cut');
        return;
      case 'edit.copy':
        void api.edit.role('copy');
        return;
      case 'edit.paste':
        void api.edit.role('paste');
        return;
      case 'edit.selectAll':
        void api.edit.role('selectAll');
        return;
      case 'view.togglePreview':
        void s.setSettings({ showPreview: !s.settings.showPreview });
        return;
      case 'view.toggleFormatSidebar':
        void s.setSettings({ showFormatSidebar: !s.settings.showFormatSidebar });
        return;
      case 'view.toggleNotesSidebar':
        void s.setSettings({ showNotesSidebar: !s.settings.showNotesSidebar });
        return;
      case 'view.appearance.system':
        void s.setSettings({ appearance: 'system' });
        return;
      case 'view.appearance.light':
        void s.setSettings({ appearance: 'light' });
        return;
      case 'view.appearance.dark':
        void s.setSettings({ appearance: 'dark' });
        return;
      case 'view.toggleNight':
        void s.setSettings({
          appearance: s.settings.appearance === 'dark' ? 'light' : 'dark',
        });
        return;
      case 'view.toggleResponsive':
        void s.setSettings({ responsiveTextSizing: !s.settings.responsiveTextSizing });
        return;
      case 'view.fontIncrease':
        void s.setSettings({ fontSize: Math.min(48, (s.settings.fontSize || 19) + 1) });
        return;
      case 'view.fontDecrease':
        void s.setSettings({ fontSize: Math.max(11, (s.settings.fontSize || 19) - 1) });
        return;
      case 'view.fontReset':
        void s.setSettings({ fontSize: 19 });
        return;
      case 'view.toggleStatusBar':
        void s.setSettings({ showStats: !s.settings.showStats });
        return;
      case 'view.toggleLineCount':
        void s.setSettings({ showLineCount: !s.settings.showLineCount });
        return;
      case 'view.syncNow':
        void api.sync.run();
        return;
      case 'view.toggleLiveFormatting':
        void s.setSettings({ liveFormatting: !s.settings.liveFormatting });
        return;
      case 'format.toggleDiacritics':
        void s.setSettings({ highlightDiacritics: !s.settings.highlightDiacritics });
        return;
      case 'format.direction.auto':
        void s.setSettings({ writingDirection: 'auto' });
        return;
      case 'format.direction.ltr':
        void s.setSettings({ writingDirection: 'ltr' });
        return;
      case 'format.direction.rtl':
        void s.setSettings({ writingDirection: 'rtl' });
        return;
      case 'translit.selection':
        editor?.transliterateSelection();
        return;
      case 'edit.copyHtml':
        void (async () => {
          const current = storeRef.current;
          const note = current.notes.find((n) => n.id === current.activeNoteId);
          if (!note) return;
          const embed = await collectFontEmbedMap(current.settings.previewTheme || 'Bulaq');
          const html = buildDocumentHtml({
            title: note.title || 'Untitled',
            markdown: note.content || '',
            previewTheme: current.settings.previewTheme || 'Bulaq',
            customCSS: current.settings.customCSS || null,
            palette: PAPER_PALETTE,
            mode: 'light',
            direction: resolveDirection(withoutHighlightTags(note.content || ''), current.settings.writingDirection),
            numerals: current.settings.numerals || 'western',
            fontEmbed: embed,
            forExport: true,
          });
          await api.clipboard.write({ text: note.content || '', html });
        })();
        return;
      default:
        if (id.startsWith('format.') || id.startsWith('insert.') || id.startsWith('transform.')) {
          const editorAny = editor as any;
          if (editorAny && typeof editorAny.run === 'function') {
            editorAny.run(id);
          }
        }
        return;
    }
  }, [api, createNote, exportCurrent, flushPersist]);

  const dispatchRef = useRef(runCommand);
  dispatchRef.current = runCommand;

  useEffect(() => {
    const off = api.app.onMenuCommand((id: string) => dispatchRef.current(id));
    return off;
  }, [api]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F1' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        dispatchRef.current('app.help');
        return;
      }
      const command = keyEventToCommand(event as any, api.platform);
      if (!command) return;
      if (isTypingTarget(event.target)) {
        if (!['file.save', 'app.settings', 'view.togglePreview'].includes(command)) return;
      }
      event.preventDefault();
      dispatchRef.current(command);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [api]);

  const activeNote = store.notes.find((n) => n.id === store.activeNoteId) || null;

  return (
    <div className={`n platform-${api.platform}`} id="app-root">
      <TitleBar
        appName="Nexanasikh"
        onSettings={() => setDialog('settings')}
        onAbout={() => setDialog('about')}
        onMenuCommand={(id) => dispatchRef.current(id)}
        syncStatus={store.syncStatus}
        onSync={async () => await api.sync.run()}
        isMaximized={isMaximized}
        onMinimize={() => api.window.minimize()}
        onToggleMaximize={() => api.window.toggleMaximize()}
        onClose={() => api.window.close()}
      />
      <div className="main">
        <NotesSidebar
          visible={store.settings.showNotesSidebar}
          notes={store.notes}
          activeId={store.activeNoteId}
          onOpenNote={openNote}
          onCreateNote={createNote}
          onDeleteNote={deleteNote}
        />
        <FormatSidebar
          visible={store.settings.showFormatSidebar}
          editorRef={editorRef}
          activeNote={activeNote}
          settings={store.settings}
          onSettingsChange={(patch) => store.setSettings(patch)}
          onFormat={(action) => dispatchRef.current(action)}
          onExportWord={() => void exportCurrent('docx')}
          onExportPdf={() => void exportCurrent('pdf')}
          onExportHtml={() => void exportCurrent('html')}
          onExportMd={() => void exportCurrent('md')}
          onExportPrint={() => void exportCurrent('print')}
          onSave={saveAsNote}
          onTransliterateSelection={() => editorRef.current?.transliterateSelection()}
          onOpenSettings={() => setDialog('settings')}
        />
        <div className="editor-column">
          {activeNote ? (
            <div className="note-head">
              <input
                className="note-title-input"
                value={activeNote.title || ''}
                placeholder="Untitled"
                onChange={(e) => handleTitleChange(e.target.value)}
                spellCheck={false}
                aria-label="Note title"
              />
              <span className="note-meta">
                {activeNote.updated ? new Date(activeNote.updated).toLocaleString() : ''}
              </span>
            </div>
          ) : null}
          <Editor
            ref={editorRef}
            note={activeNote}
            settings={store.settings}
            onChange={handleContentChange}
            onLearnTransliteration={learnTransliteration}
          />
        </div>
        <Preview
          visible={store.settings.showPreview}
          note={activeNote}
          settings={store.settings}
          theme={store.settings.theme}
        />
      </div>
      <StatusBar
        note={activeNote}
        settings={store.settings}
        syncStatus={store.syncStatus}
        onSync={() => void api.sync.run()}
      />
      {dialog === 'about' && <AboutDialog onClose={() => setDialog(null)} />}
      {dialog === 'settings' && (
        <SettingsDialog
          settings={store.settings}
          onSave={async (patch) => {
            await store.setSettings(patch);
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
