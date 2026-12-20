import React from 'react';
import {
  BookOpen,
  Settings,
  Info,
  Minus,
  Square,
  Copy,
  X,
  RefreshCw,
} from 'lucide-react';

interface TitleBarProps {
  appName: string;
  onSettings: () => void;
  onAbout: () => void;
  onMenuCommand: (id: string) => void;
  syncStatus: any;
  onSync: () => void | Promise<void>;
  isMaximized: boolean;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
}

export default function TitleBar({
  appName,
  onSettings,
  onAbout,
  onSync,
  isMaximized,
  onMinimize,
  onToggleMaximize,
  onClose,
}: TitleBarProps) {
  const isMac = (window as any).nexa?.platform === 'darwin';
  return (
    <header className="titlebar">
      <div className="titlebar-left">
        <BookOpen size={18} strokeWidth={1.7} />
        <span className="titlebar-title">{appName}</span>
      </div>
      <div className="titlebar-right">
        <button
          className="icon-btn"
          title="Sync now"
          aria-label="Sync now"
          onClick={() => void onSync()}
        >
          <RefreshCw size={16} strokeWidth={1.6} />
        </button>
        <button className="icon-btn" title="Settings" aria-label="Settings" onClick={onSettings}>
          <Settings size={16} strokeWidth={1.6} />
        </button>
        <button className="icon-btn" title="About Nexanasikh" aria-label="About Nexanasikh" onClick={onAbout}>
          <Info size={16} strokeWidth={1.6} />
        </button>
        {!isMac && (
          <>
            <span style={{ width: 1, height: 18, background: 'var(--border)', margin: '0 2px' }} />
            <button className="icon-btn" title="Minimize" aria-label="Minimize" onClick={onMinimize}>
              <Minus size={16} strokeWidth={1.6} />
            </button>
            <button className="icon-btn" title="Maximize" aria-label="Maximize" onClick={onToggleMaximize}>
              {isMaximized ? <Copy size={15} strokeWidth={1.6} /> : <Square size={13} strokeWidth={1.6} />}
            </button>
            <button className="icon-btn win-close" title="Close" aria-label="Close" onClick={onClose}>
              <X size={16} strokeWidth={1.6} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
