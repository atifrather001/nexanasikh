export type TranslitTarget = 'urdu' | 'arabic' | 'hebrew';
export type ThemeAppearance = 'system' | 'light' | 'dark';
export type Numerals = 'western' | 'arabic-indic' | 'persian';
export type WritingDirectionPreference = 'auto' | 'ltr' | 'rtl';
export type ResolvedDirection = 'ltr' | 'rtl';
export type FormatSidebarWidth = 'narrow' | 'medium' | 'wide';

export interface Note {
  id: string;
  title: string;
  content: string;
  created: string;
  updated: string;
  deleted: boolean;
  deletedAt: string | null;
}

export interface SyncStats {
  pulled: number;
  pushed: number;
  conflicts: number;
  processed: number;
  updatedAt: number;
}

export interface SyncStatus {
  state: 'disabled' | 'syncing' | 'synced' | 'error';
  folder: string | null;
  lastSyncAt: string | null;
  message: string | null;
  stats?: SyncStats;
  at?: string;
  reason?: string;
}

export interface CloudFolder {
  provider: string;
  path: string;
  suggestedPath: string;
}

export interface AppInfo {
  name: string;
  version: string;
  electron: string;
  chrome: string;
  node: string;
  platform: string;
  arch: string;
  osRelease: string;
  systemVersion: string;
  isPackaged: boolean;
  libraryPath: string;
}

export interface LearnedTransliterations {
  urdu: Record<string, string>;
  arabic: Record<string, string>;
  hebrew: Record<string, string>;
}

export interface Settings {
  version: 1;
  theme: string;
  appearance: ThemeAppearance;
  editorFont: string;
  fallbackFont: string;
  fontSize: number;
  lineHeight: number;
  ligatures: boolean;
  kerning: boolean;
  highlightDiacritics: boolean;
  liveFormatting: boolean;
  responsiveTextSizing: boolean;
  showStats: boolean;
  showLineCount: boolean;
  spellcheck: boolean;
  showPreview: boolean;
  previewTheme: string;
  previewSyncRate: number;
  numerals: Numerals;
  writingDirection: WritingDirectionPreference;
  showFormatSidebar: boolean;
  showNotesSidebar: boolean;
  formatSidebarWidth: FormatSidebarWidth;
  transliteration: {
    enabled: boolean;
    target: TranslitTarget;
    autoCommit: boolean;
    showSuggestions: boolean;
  };
  learnedTransliterations: LearnedTransliterations;
  customFont: { fileName: string; label: string } | null;
  customCSS: string | null;
  sync: {
    enabled: boolean;
    folder: string | null;
    autoSync: boolean;
  };
  lastNoteId: string | null;
}

export interface ExportFilePayload {
  content: string;
  suggestedName: string;
  title?: string;
  encoding?: 'utf8' | 'base64';
  filters?: { name: string; extensions: string[] }[];
}

export interface UpdateState {
  status: 'idle' | 'checking' | 'current' | 'downloading' | 'ready' | 'error';
  current: string;
  text: string;
  button: string;
  action: 'run' | 'cancel' | 'quit';
}

export interface NexaApi {
  platform: string;
  app: {
    info: () => Promise<AppInfo>;
    openExternal: (url: string) => Promise<boolean>;
    copyText: (text: string) => Promise<boolean>;
    onMenuCommand: (callback: (id: string) => void) => () => void;
    onOpenedNote: (callback: (id: string) => void) => () => void;
    onE2EReady: (callback: () => void) => () => void;
  };
  updates: {
    get: () => Promise<UpdateState>;
    act: (action: UpdateState['action']) => void;
    onState: (callback: (state: UpdateState) => void) => () => void;
  };
  window: {
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<boolean | null>;
    close: () => Promise<void>;
    onMaximized: (callback: (value: boolean) => void) => () => void;
  };
  settings: {
    get: () => Promise<Partial<Settings>>;
    set: (settings: Settings) => Promise<Settings>;
  };
  dialog: {
    pickFiles: (options: {
      title?: string;
      multi?: boolean;
      filters?: { name: string; extensions: string[] }[];
    }) => Promise<string[]>;
    pickFolder: (options: { title?: string; defaultPath?: string }) => Promise<string | null>;
  };
  notes: {
    list: () => Promise<Note[]>;
    create: (initial?: Partial<Note>) => Promise<Note>;
    save: (note: Note) => Promise<Note>;
    delete: (id: string) => Promise<Note>;
    importFiles: (files: string[]) => Promise<Note[]>;
    exportFile: (payload: ExportFilePayload) => Promise<string | null>;
  };
  export: {
    pdf: (payload: { html: string; suggestedName: string }) => Promise<string | null>;
    print: (payload: { html: string }) => Promise<{ ok: boolean; reason: string | null }>;
    docx: (payload: { content: string; title: string; suggestedName: string; direction: string }) => Promise<string | null>;
  };
  fonts: {
    read: (fileName: string) => Promise<{ fileName: string; base64: string }>;
    importCustom: () => Promise<{ fileName: string; originalName: string; base64: string } | null>;
    loadCustom: (fileName: string) => Promise<{ fileName: string; base64: string }>;
  };
  language: {
    read: () => Promise<Record<string, string>>;
  };
  clipboard: {
    write: (payload: { text: string; html?: string }) => Promise<boolean>;
  };
  edit: {
    role: (action: 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll') => Promise<boolean>;
  };
  files: {
    readText: (filePath: string) => Promise<string>;
  };
  sync: {
    status: () => Promise<SyncStatus>;
    run: () => Promise<{ ok: boolean; stats?: SyncStats; error?: string; reason?: string }>;
    detect: () => Promise<CloudFolder[]>;
    chooseFolder: () => Promise<string | null>;
    openFolder: (folder?: string) => Promise<string>;
    onStatus: (callback: (status: SyncStatus) => void) => () => void;
    onNotesChanged: (callback: (payload: { reason: string; stats?: SyncStats }) => void) => () => void;
  };
}

declare global {
  interface Window {
    nexa: NexaApi;
  }
}
