'use client';

import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Settings, Note, SyncStatus } from '../types';
import { DEFAULT_SETTINGS, mergeSettings, cloneSettings } from '../lib/settings';
import type { Store } from '../store';

const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = React.useContext(StoreContext);
  if (!store) throw new Error('useStore must be used within StoreProvider');
  return store;
}

export interface StoreProviderProps {
  children: React.ReactNode;
  api: any;
  initialSettings?: Partial<Settings>;
}

export function StoreProvider({ children, api, initialSettings }: StoreProviderProps) {
  const [settings, setSettingsState] = useState<Settings>(() =>
    mergeSettings({ ...DEFAULT_SETTINGS, ...initialSettings })
  );
  const [notes, setNotesState] = useState<Note[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [syncStatus, setSyncStatusState] = useState<SyncStatus>({
    state: 'disabled',
    folder: null,
    lastSyncAt: null,
    message: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const next = mergeSettings({ ...settings, ...patch });
      await api.settings.set(next);
      setSettingsState(next);
      setError(null);
    },
    [api, settings]
  );

  const setNotes = useCallback((next: Note[]) => {
    setNotesState(next);
  }, []);

  const upsertNote = useCallback((next: Note) => {
    setNotesState((prev) => {
      const index = prev.findIndex((n) => n.id === next.id);
      if (index === -1) return [...prev, next];
      const copy = [...prev];
      copy[index] = next;
      return copy;
    });
  }, []);

  const removeNote = useCallback((id: string) => {
    setNotesState((prev) => {
      const next = prev.filter((n) => n.id !== id);
      return next;
    });
    if (activeNoteId === id) setActiveNoteId(null);
  }, [activeNoteId]);

  const setSyncStatus = useCallback((patch: Partial<SyncStatus>) => {
    setSyncStatusState((prev) => ({ ...prev, ...patch }));
  }, []);

  const reloadSettings = useCallback(async () => {
    const raw = await api.settings.get();
    setSettingsState(mergeSettings(raw));
  }, [api]);

  const store: Store = useMemo(
    () => ({
      settings,
      notes,
      activeNoteId,
      syncStatus,
      loading,
      error,
      setSettings,
      setNotes,
      upsertNote,
      removeNote,
      setActiveNote: setActiveNoteId,
      setSyncStatus,
      setLoading,
      setError,
      reloadSettings,
    }),
    [
      settings,
      notes,
      activeNoteId,
      syncStatus,
      loading,
      error,
      setSettings,
      setNotes,
      upsertNote,
      removeNote,
      setActiveNoteId,
      setSyncStatus,
      reloadSettings,
    ]
  );

  return (
    <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
  );
}
