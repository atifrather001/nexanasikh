import type { Settings, Note, SyncStatus } from './types';
import { DEFAULT_SETTINGS } from './lib/settings';

export type { Settings, Note, SyncStatus };

export interface StoreState {
  settings: Settings;
  notes: Note[];
  activeNoteId: string | null;
  syncStatus: SyncStatus;
  loading: boolean;
  error: string | null;
}

export interface StoreActions {
  setSettings: (patch: Partial<Settings>) => Promise<void>;
  setNotes: (notes: Note[]) => void;
  upsertNote: (note: Note) => void;
  removeNote: (id: string) => void;
  setActiveNote: (id: string | null) => void;
  setSyncStatus: (patch: Partial<SyncStatus>) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  reloadSettings: () => Promise<void>;
}

export type Store = StoreState & StoreActions;

export function initialStoreState(): StoreState {
  return {
    settings: { ...DEFAULT_SETTINGS },
    notes: [],
    activeNoteId: null,
    syncStatus: {
      state: 'disabled',
      folder: null,
      lastSyncAt: null,
      message: null,
    },
    loading: true,
    error: null,
  };
}
