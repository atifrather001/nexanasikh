import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Bold,
  ChevronLeft,
  Eye,
  Heading2,
  Highlighter,
  Italic,
  Eraser,
  KeyboardOff,
  List,
  ListTodo,
  Pencil,
  Plus,
  Quote,
  Redo2,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { Note, Settings, TranslitTarget } from '../types';
import Editor, { type EditorApi } from '../components/Editor';
import Preview from '../components/Preview';
import { StoreProvider, useStore } from '../store/StoreProvider';
import { FONTS } from '../lib/fonts';
import { getPreviewFontFiles } from '../lib/previewThemes';
import { applyTheme, resolveColorMode, THEMES } from '../lib/themes';
import { loadUrduEngine, normalizeKey, TRANSLIT_TARGETS } from '../lib/transliterate';
import { HIGHLIGHT_COLORS, withoutHighlightTags } from '../lib/highlight';
import { makeBackup, notesToBackUp, readBackup, recordBackup, type BackupRecord } from './backup';
import { readTextFiles } from './importFiles';
import { makeReadableCopy } from './readable';
import { deviceStore, isEmbedded, isNative, library, onUpdateReady, readFonts, readLanguageFiles, saveFile, settingsStore, shouldInstall } from './device';
import { newId } from './noteFile';

const WELCOME = [
  '# خوش آمدید',
  '',
  'Type Urdu with English letters. Try `mein`, `aap kaise hain` or `shukriya`.',
  '',
  '- **Space** writes the first suggestion',
  '- Tap another suggestion to use it instead',
  '- **Delete** straight afterwards brings back what you typed',
  '- The **اردو** button below switches to plain English',
  '',
  isNative
    ? 'Your notes stay on this iPhone. You can also find them in the Files app, under Nexanasikh.'
    : 'Your notes stay in this app on this device. Save a backup from Settings now and then.',
].join('\n');

const UNTITLED = 'Untitled';

function blankNote(title = UNTITLED, content = ''): Note {
  const now = new Date().toISOString();
  return { id: newId(), title, content, created: now, updated: now, deleted: false, deletedAt: null };
}

/** The note's title, or its first line until it has one. */
function displayTitle(note: Note): string {
  if (note.title && note.title !== UNTITLED) return note.title;
  const line = note.content.split('\n').find((text) => text.trim()) || '';
  return withoutHighlightTags(line).replace(/^[\s#>*+-]+|[*_`~=]/g, '').trim().slice(0, 80) || UNTITLED;
}

export default function MobileApp() {
  return (
    <StoreProvider api={{ settings: settingsStore }}>
      <Shell />
    </StoreProvider>
  );
}

function Shell() {
  const store = useStore();
  const storeRef = useRef(store);
  storeRef.current = store;
  const editorRef = useRef<EditorApi | null>(null);
  const started = useRef(false);
  const pending = useRef<{ note: Note; timer: ReturnType<typeof setTimeout> } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [preview, setPreview] = useState(false);

  const { settings } = store;

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        await store.reloadSettings();
        let notes = await library.list();
        if (notes.length === 0) {
          const welcome = blankNote('Welcome to Nexanasikh', WELCOME);
          await library.save(welcome);
          notes = [welcome];
        }
        store.setNotes(notes);
      } catch (error) {
        store.setError(`Your notes could not be opened. ${error instanceof Error ? error.message : error}`);
      }
      store.setLoading(false);
      // After the list is on screen: reading the word data takes a moment.
      setTimeout(() => {
        readLanguageFiles().then(loadUrduEngine).catch((error) => {
          console.error('Roman Urdu data could not be loaded', error);
        });
      }, 50);
    })();
  }, []);

  useLayoutEffect(() => {
    const apply = () => {
      applyTheme(settings.theme, resolveColorMode(settings.appearance));
      // The strip behind the clock takes the page's colour.
      let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        document.head.append(meta);
      }
      meta.content = getComputedStyle(document.documentElement).getPropertyValue('--editor-bg').trim();
    };
    apply();
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    dark.addEventListener('change', apply);
    return () => dark.removeEventListener('change', apply);
  }, [settings.theme, settings.appearance]);

  // ---------- saving ----------
  // Notes whose last save failed. They are tried again until they are stored.
  const unsaved = useRef(new Map<string, Note>());
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const save = useCallback(async (note: Note) => {
    const failed = unsaved.current;
    try {
      await library.save(note);
      if ((failed.get(note.id)?.updated ?? '') <= note.updated) failed.delete(note.id);
      if (failed.size === 0) storeRef.current.setError(null);
    } catch (error) {
      if ((failed.get(note.id)?.updated ?? '') <= note.updated) failed.set(note.id, note);
      storeRef.current.setError(`This note is not saved yet. Trying again. ${error instanceof Error ? error.message : error}`);
      clearTimeout(retryTimer.current);
      retryTimer.current = setTimeout(() => {
        for (const item of [...failed.values()]) {
          // A newer edit saves itself.
          if (pending.current?.note.id !== item.id) void save(item);
        }
      }, 2000);
    }
  }, []);

  const flush = useCallback(() => {
    if (!pending.current) return;
    clearTimeout(pending.current.timer);
    void save(pending.current.note);
    pending.current = null;
  }, [save]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
    };
  }, [flush]);

  // ---------- new versions of the web app ----------
  const [updateReady, setUpdateReady] = useState(false);
  useEffect(() => onUpdateReady(() => setUpdateReady(true)), []);

  const openUpdate = async () => {
    if (pending.current) {
      const { note, timer } = pending.current;
      clearTimeout(timer);
      pending.current = null;
      await save(note);
    }
    // A note that could not be stored exists only on this page.
    if (unsaved.current.size === 0) window.location.reload();
  };

  const editNote = useCallback((patch: Partial<Note>) => {
    const s = storeRef.current;
    const current = s.notes.find((n) => n.id === s.activeNoteId);
    if (!current) return;
    // Title and text can change before the next render, so start from the newest.
    const base = pending.current?.note.id === current.id ? pending.current.note : current;
    const note = { ...base, ...patch, updated: new Date().toISOString() };
    s.upsertNote(note);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { note, timer: setTimeout(flush, 350) };
  }, [flush]);

  // ---------- notes ----------
  const create = () => {
    const note = blankNote();
    store.upsertNote(note);
    void save(note);
    setPreview(false);
    store.setActiveNote(note.id);
  };

  const open = (note: Note) => {
    setPreview(false);
    store.setActiveNote(note.id);
  };

  const close = () => {
    flush();
    store.setActiveNote(null);
  };

  const setDeleted = (note: Note, deleted: boolean) => {
    const now = new Date().toISOString();
    const next = { ...note, deleted, deletedAt: deleted ? now : null, updated: now };
    store.upsertNote(next);
    void save(next);
  };

  // ---------- backup ----------
  const [backedUp, setBackedUp] = useState(() => deviceStore.get<BackupRecord>('backup', {}));
  // "Later" hides the reminder for the rest of the day.
  const [skippedOn, setSkippedOn] = useState(() => deviceStore.get('backupSkipped', ''));
  const [today, setToday] = useState(() => new Date().toLocaleDateString('en-CA'));
  useEffect(() => {
    // The app can stay open for days, so look at the date when it comes back.
    const onShow = () => setToday(new Date().toLocaleDateString('en-CA'));
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);
  const waiting = isNative || isEmbedded || store.loading || skippedOn === today
    ? 0
    : notesToBackUp(store.notes, backedUp).filter((note) => note.content !== WELCOME).length;

  const markBackedUp = (notes: Note[]) => {
    setBackedUp((record) => {
      const next = recordBackup(notes, record);
      deviceStore.set('backup', next);
      return next;
    });
  };

  /** Throws when the person closes the share sheet, so that doesn't count as a backup. */
  const backUp = async () => {
    const { notes } = store;
    await saveFile(`Nexanasikh backup ${today}.json`, makeBackup(notes));
    markBackedUp(notes);
    // Clears an earlier failed backup, but not a note that is still waiting to be stored.
    if (unsaved.current.size === 0) store.setError(null);
  };

  const backUpNow = async () => {
    try {
      await backUp();
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') store.setError(`The backup was not saved. ${error instanceof Error ? error.message : error}`);
    }
  };

  const skipBackup = () => {
    deviceStore.set('backupSkipped', today);
    setSkippedOn(today);
  };

  const restore = async (file: File): Promise<string> => {
    const notes = readBackup(await file.text(), storeRef.current.notes);
    for (const note of notes) {
      await library.save(note);
      storeRef.current.upsertNote(note);
    }
    markBackedUp(notes);
    if (notes.length === 0) {
      const inTrash = storeRef.current.notes.some((note) => note.deleted);
      return `Everything in this backup is already here.${inTrash ? ' Deleted notes are under Trash, on the notes list.' : ''}`;
    }
    return `Restored ${notes.length} ${notes.length === 1 ? 'note' : 'notes'}.`;
  };

  const importFiles = async (files: File[]): Promise<string> => {
    const { notes, skipped, unreadable } = await readTextFiles(files, storeRef.current.notes);
    for (const note of notes) {
      await library.save(note);
      storeRef.current.upsertNote(note);
    }
    const count = (n: number) => `${n} ${n === 1 ? 'note' : 'notes'}`;
    return [
      notes.length > 0 && `Added ${count(notes.length)}. Tap Done to see your notes.`,
      skipped.length > 0 && `${count(skipped.length)} already here.`,
      unreadable.length > 0 && `Not a text file: ${unreadable.join(', ')}.`,
    ].filter(Boolean).join(' ');
  };

  const learn = useCallback((target: TranslitTarget, word: string, candidate: string) => {
    const s = storeRef.current;
    const learned = s.settings.learnedTransliterations;
    void s.setSettings({
      learnedTransliterations: { ...learned, [target]: { ...learned[target], [normalizeKey(word)]: candidate } },
    });
  }, []);

  const active = store.notes.find((n) => n.id === store.activeNoteId) || null;

  return (
    <div className="phone">
      {store.error && <div className="phone-error" role="alert">{store.error}</div>}
      {updateReady && (
        <div className="phone-update" role="status">
          <span>A new version is ready.</span>
          <button className="phone-text" onClick={() => void openUpdate()}>Update</button>
        </div>
      )}
      {active ? (
        <>
          <header className="phone-bar">
            <button className="phone-btn" aria-label="Back to notes" onClick={close}><ChevronLeft /></button>
            <input
              className="phone-title"
              dir="auto"
              value={active.title === UNTITLED ? '' : active.title}
              placeholder="Title"
              aria-label="Note title"
              spellCheck={false}
              onChange={(e) => editNote({ title: e.target.value })}
            />
            <button
              className="phone-btn"
              aria-label={preview ? 'Edit' : 'Preview'}
              onClick={() => setPreview(!preview)}
            >
              {preview ? <Pencil /> : <Eye />}
            </button>
          </header>
          <main className="phone-page" hidden={preview}>
            <Editor
              ref={editorRef}
              note={active}
              settings={settings}
              onChange={(content) => editNote({ content })}
              onLearnTransliteration={learn}
              softKeyboard
            />
          </main>
          {preview ? (
            <main className="phone-page">
              <Preview visible note={active} settings={settings} theme={settings.theme} />
            </main>
          ) : (
            <FormatBar editorRef={editorRef} settings={settings} onSettings={(patch) => void store.setSettings(patch)} />
          )}
        </>
      ) : (
        <NoteList
          notes={store.notes}
          loading={store.loading}
          onOpen={open}
          onCreate={create}
          onSetDeleted={setDeleted}
          waiting={waiting}
          onBackup={() => void backUpNow()}
          onSkipBackup={skipBackup}
          onSettings={() => setSettingsOpen(true)}
        />
      )}
      {settingsOpen && (
        <SettingsSheet
          settings={settings}
          onChange={(patch) => void store.setSettings(patch)}
          onBackup={backUp}
          onReadable={async () => {
            const page = makeReadableCopy(store.notes, settings, await readFonts(getPreviewFontFiles(settings.previewTheme)));
            await saveFile(`Nexanasikh notes ${new Date().toLocaleDateString('en-CA')}.html`, page, 'text/html');
          }}
          onRestore={restore}
          onImport={importFiles}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}

function NoteList({ notes, loading, waiting, onOpen, onCreate, onSetDeleted, onBackup, onSkipBackup, onSettings }: {
  notes: Note[];
  loading: boolean;
  /** Notes that aren't in the last backup. */
  waiting: number;
  onBackup: () => void;
  onSkipBackup: () => void;
  onOpen: (note: Note) => void;
  onCreate: () => void;
  onSetDeleted: (note: Note, deleted: boolean) => void;
  onSettings: () => void;
}) {
  const [query, setQuery] = useState('');
  const [trash, setTrash] = useState(false);
  const q = query.trim().toLowerCase();
  const shown = notes
    .filter((n) => n.deleted === trash && (!q || `${n.title}\n${n.content}`.toLowerCase().includes(q)))
    .sort((a, b) => b.updated.localeCompare(a.updated));

  let empty = 'No notes yet. Tap + to start writing.';
  if (loading) empty = 'Opening your notes…';
  else if (q) empty = 'No notes match.';
  else if (trash) empty = 'Trash is empty.';

  return (
    <>
      <header className="phone-bar">
        <h1>{trash ? 'Trash' : 'Notes'}</h1>
        <button className="phone-text" onClick={() => setTrash(!trash)}>{trash ? 'Notes' : 'Trash'}</button>
        <button className="phone-btn" aria-label="Settings" onClick={onSettings}><SettingsIcon /></button>
      </header>
      {shouldInstall && (
        <p className="phone-install">
          Before you write, open Safari's menu, tap <b>Share</b>, then <b>Add to Home Screen</b>. Safari can clear notes kept in a web page.
        </p>
      )}
      {waiting > 0 && (
        <div className="phone-backup" role="status">
          <span>{waiting === 1 ? "1 note isn't" : `${waiting} notes aren't`} in your last backup.</span>
          <button className="phone-text" onClick={onSkipBackup}>Later</button>
          <button className="phone-text" onClick={onBackup}>Back up</button>
        </div>
      )}
      <label className="phone-search">
        <Search size={17} />
        <input dir="auto" value={query} placeholder="Search notes" onChange={(e) => setQuery(e.target.value)} />
      </label>
      <ul className="phone-notes">
        {shown.map((note) => (
          <li key={note.id}>
            <button className="phone-note" disabled={trash} onClick={() => onOpen(note)}>
              <strong dir="auto">{displayTitle(note)}</strong>
              <span>{new Date(note.updated).toLocaleDateString()}</span>
            </button>
            {trash ? (
              <button className="phone-btn" aria-label="Restore note" onClick={() => onSetDeleted(note, false)}><RotateCcw /></button>
            ) : (
              <button className="phone-btn" aria-label="Move note to trash" onClick={() => onSetDeleted(note, true)}><Trash2 /></button>
            )}
          </li>
        ))}
        {shown.length === 0 && <li className="phone-empty">{empty}</li>}
      </ul>
      {!trash && !loading && (
        <button className="phone-new" aria-label="New note" onClick={onCreate}><Plus /></button>
      )}
    </>
  );
}

const FORMATS: [string, string, typeof Bold][] = [
  ['format.bold', 'Bold', Bold],
  ['format.italic', 'Italic', Italic],
  ['format.highlight', 'Highlight', Highlighter],
  ['format.heading2', 'Heading', Heading2],
  ['format.bulletList', 'Bullet list', List],
  ['format.taskList', 'Checklist', ListTodo],
  ['format.blockquote', 'Quote', Quote],
];

function FormatBar({ editorRef, settings, onSettings }: {
  editorRef: React.RefObject<EditorApi | null>;
  settings: Settings;
  onSettings: (patch: Partial<Settings>) => void;
}) {
  const { transliteration } = settings;
  const target = TRANSLIT_TARGETS.find((t) => t.id === transliteration.target);
  const [picking, setPicking] = useState(false);
  if (picking) {
    const pick = (color: string) => {
      setPicking(false);
      editorRef.current?.run(`format.highlight.${color}`);
    };
    return (
      <nav className="phone-tools" aria-label="Highlight colour" onMouseDown={(e) => e.preventDefault()}>
        <button className="phone-btn" aria-label="Back to formatting" onClick={() => setPicking(false)}><ChevronLeft /></button>
        <div className="phone-colors">
          {HIGHLIGHT_COLORS.map((color) => (
            <button key={color} className={`phone-color hl-${color}`} aria-label={color} onClick={() => pick(color)} />
          ))}
          <button className="phone-color" aria-label="theme colour" onClick={() => pick('theme')} />
        </div>
        <button className="phone-btn" aria-label="Remove highlight" onClick={() => pick('none')}><Eraser /></button>
      </nav>
    );
  }
  return (
    // Keeping the press from moving focus keeps the keyboard up.
    <nav className="phone-tools" onMouseDown={(e) => e.preventDefault()}>
      <button
        className="phone-lang"
        aria-label={`Type ${target?.label ?? 'Urdu'} with English letters`}
        aria-pressed={transliteration.enabled}
        onClick={() => onSettings({ transliteration: { ...transliteration, enabled: !transliteration.enabled } })}
      >
        {transliteration.enabled ? target?.short : 'EN'}
      </button>
      <div className="phone-formats">
        <button className="phone-btn" aria-label="Undo" onClick={() => editorRef.current?.undo()}><Undo2 /></button>
        <button className="phone-btn" aria-label="Redo" onClick={() => editorRef.current?.redo()}><Redo2 /></button>
        {FORMATS.map(([action, label, Icon]) => (
          <button key={action} className="phone-btn" aria-label={label} onClick={() => (action === 'format.highlight' ? setPicking(true) : editorRef.current?.run(action))}>
            <Icon />
          </button>
        ))}
      </div>
      <button
        className="phone-btn"
        aria-label="Hide keyboard"
        onClick={() => (document.activeElement as HTMLElement | null)?.blur()}
      >
        <KeyboardOff />
      </button>
    </nav>
  );
}

function SettingsSheet({ settings, onChange, onBackup, onReadable, onRestore, onImport, onClose }: {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onBackup: () => Promise<void>;
  onReadable: () => Promise<void>;
  onRestore: (file: File) => Promise<string>;
  onImport: (files: File[]) => Promise<string>;
  onClose: () => void;
}) {
  const [message, setMessage] = useState('');
  const [credits, setCredits] = useState('');
  const attempt = async (work: () => Promise<string>) => {
    try {
      setMessage(await work());
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error)?.name !== 'AbortError') setMessage(error instanceof Error ? error.message : String(error));
    }
  };
  const showCredits = () => attempt(async () => {
    const texts = await Promise.all(
      ['licenses/THIRD-PARTY-NOTICES.md', 'language/NOTICE.md', 'licenses/OFL-1.1.txt', 'language/LGPL-2.1.txt'].map(async (path) => {
        const response = await fetch(`./${path}`);
        if (!response.ok) throw new Error('The credits could not be opened.');
        return response.text();
      }),
    );
    setCredits(texts.join('\n\n\n'));
    return '';
  });
  if (credits) {
    return (
      <div className="phone-sheet" role="dialog" aria-label="Credits and licences">
        <header className="phone-bar">
          <h1>Credits</h1>
          <button className="phone-text" onClick={() => setCredits('')}>Back</button>
        </header>
        <pre className="phone-credits">{credits}</pre>
      </div>
    );
  }
  const choice = <T extends string>(label: string, value: T, options: [T, string][], set: (value: T) => void) => (
    <label className="phone-setting">
      <span>{label}</span>
      <select value={value} onChange={(e) => set(e.target.value as T)}>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
  return (
    <div className="phone-sheet" role="dialog" aria-label="Settings">
      <header className="phone-bar">
        <h1>Settings</h1>
        <button className="phone-text" onClick={onClose}>Done</button>
      </header>
      <div className="phone-settings">
        {choice('Type with English letters', settings.transliteration.target, TRANSLIT_TARGETS.map((t) => [t.id, t.label]),
          (target) => onChange({ transliteration: { ...settings.transliteration, target } }))}
        {choice('Direction', settings.writingDirection, [['auto', 'Automatic'], ['rtl', 'Right to left'], ['ltr', 'Left to right']],
          (writingDirection) => onChange({ writingDirection }))}
        {choice('Font', settings.editorFont, FONTS.filter((f) => f.files.length && f.category !== 'syriac').map((f) => [f.family, f.label]),
          (editorFont) => onChange({ editorFont }))}
        <label className="phone-setting">
          <span>Text size</span>
          <input
            type="range" min={16} max={34} value={settings.fontSize}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
          />
        </label>
        {choice('Appearance', settings.appearance, [['system', 'Same as iPhone'], ['light', 'Light'], ['dark', 'Dark']],
          (appearance) => onChange({ appearance }))}
        {choice('Colour', settings.theme, THEMES.map((t) => [t.id, t.name]), (theme) => onChange({ theme }))}
        {!isNative && (
          <>
            <label className="phone-setting">
              <span>Open notes from another app<small>Markdown (.md) or text files, several at once</small></span>
              <input
                className="phone-file" type="file" multiple
                // The last type is any file: iPhones grey out .md files they don't know.
                accept=".md,.markdown,.txt,text/plain,application/octet-stream"
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])];
                  e.target.value = '';
                  if (files.length) void attempt(() => onImport(files));
                }}
              />
            </label>
            <button className="phone-setting" onClick={() => void attempt(async () => { await onReadable(); return ''; })}>
              <span>Save notes to read<small>One page you can open and print, without the trash</small></span>
            </button>
            <button className="phone-setting" onClick={() => void attempt(async () => { await onBackup(); return ''; })}>
              <span>Save a backup<small>For restoring your notes later, not for reading</small></span>
            </button>
            <label className="phone-setting">
              Restore from a backup
              <input
                className="phone-file" type="file" accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void attempt(() => onRestore(file));
                }}
              />
            </label>
          </>
        )}
        <button className="phone-setting" onClick={() => void showCredits()}>Credits and licences</button>
        {message && <p className="phone-message" role="status">{message}</p>}
        <p className="phone-message">Your notes are kept only on this device. Nothing you write is sent anywhere.</p>
      </div>
    </div>
  );
}
