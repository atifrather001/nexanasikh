import React from 'react';
import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import type { Note, SyncStatus } from '../types';
import { computeStatistics } from '../lib/stats';

interface StatusBarProps {
  note: Note | null;
  settings: any;
  syncStatus: SyncStatus;
  onSync?: () => void;
}

export default function StatusBar({ note, settings, syncStatus, onSync }: StatusBarProps) {
  if (!settings.showStats) return null;
  const stats = computeStatistics(note?.content || '');
  const label = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  let syncLabel = 'Local only';
  let syncIcon = <CloudOff size={12} />;
  if (syncStatus.state === 'syncing') {
    syncLabel = 'Syncing…';
    syncIcon = <RefreshCw size={12} />;
  } else if (syncStatus.state === 'synced') {
    syncLabel = 'Synced';
    syncIcon = <Cloud size={12} />;
  } else if (syncStatus.state === 'error') {
    syncLabel = 'Sync error';
    syncIcon = <CloudOff size={12} />;
  } else if (syncStatus.folder) {
    syncLabel = 'Sync paused';
    syncIcon = <CloudOff size={12} />;
  }

  return (
    <footer className="statusbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 3, minWidth: 0, overflow: 'hidden' }}>
        <span className="statusbar-item">{label(stats.words, 'word', 'words')}</span>
        <span className="statusbar-item">{label(stats.characters, 'character', 'characters')}</span>
        <span className="statusbar-item">{label(stats.letters, 'letter', 'letters')}</span>
        <span className="statusbar-item">{label(stats.sentences, 'sentence', 'sentences')}</span>
        {settings.showLineCount && (
          <span className="statusbar-item">{label(stats.lines, 'line', 'lines')}</span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span className="statusbar-item">
          Direction: {settings.writingDirection === 'auto' ? 'Auto' : settings.writingDirection.toUpperCase()}
        </span>
        <button
          className="statusbar-item"
          title={syncStatus.folder || 'No sync folder configured'}
          onClick={onSync}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
        >
          {syncIcon} {syncLabel}
        </button>
      </div>
    </footer>
  );
}
