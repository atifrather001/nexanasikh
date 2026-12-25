import React, { useCallback, useEffect, useState } from 'react';
import type { Settings, TranslitTarget } from '../types';
import { getTheme, THEMES, DEFAULT_THEME_ID } from '../lib/themes';
import { FONTS, CUSTOM_FONT_FAMILY, getFontSpec } from '../lib/fonts';
import { Settings as SettingsIcon, FolderOpen, Save, Cloud, RefreshCw } from 'lucide-react';
import { useUpdates } from './useUpdates';

interface SettingsDialogProps {
  settings: Settings;
  onSave: (patch: Partial<Settings>) => void | Promise<void>;
  onClose: () => void;
}

const NUMERALS: { id: string; label: string }[] = [
  { id: 'western', label: 'Western (0-9)' },
  { id: 'arabic-indic', label: 'Arabic-Indic (٠-٩)' },
  { id: 'persian', label: 'Persian (۰-۹)' },
];

const TRANSLIT_TARGETS: { id: TranslitTarget; label: string }[] = [
  { id: 'urdu', label: 'Urdu (اردو)' },
  { id: 'arabic', label: 'Arabic (العربية)' },
  { id: 'hebrew', label: 'Hebrew (עברית)' },
];

export default function SettingsDialog({
  settings,
  onSave,
  onClose,
}: SettingsDialogProps) {
  const [values, setValues] = useState<Settings>(settings);
  const [syncStatus, setSyncStatus] = useState<any>(null);
  const [cloudFolders, setCloudFolders] = useState<any[]>([]);
  const updates = useUpdates();

  useEffect(() => {
    let alive = true;
    window.nexa.sync
      .status()
      .then((status) => {
        if (alive && status) setSyncStatus(status);
      })
      .catch(() => {});
    void window.nexa.sync
      .detect()
      .then((folders) => {
        if (alive) setCloudFolders(folders || []);
      })
      .catch(() => {});
    const off = window.nexa.sync.onStatus((status) => setSyncStatus(status));
    return () => {
      alive = false;
      if (typeof off === 'function') off();
    };
  }, []);

  const set = (key: string, value: unknown) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    const patch: Record<string, unknown> = {};
    for (const key of Object.keys(values) as (keyof Settings)[]) {
      if (values[key] !== settings[key]) patch[key] = values[key];
    }
    await onSave(patch as Partial<Settings>);
  };

  return (
    <div className="dialog-overlay" onClick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}>
      <div className="dialog" style={{ maxHeight: '92vh' }}>
        <div className="dialog-header">
          <SettingsIcon size={22} style={{ color: 'var(--accent)' }} />
          <div>
            <div className="dialog-title">Settings</div>
            <div className="dialog-sub">Appearance, editor, transliteration and sync</div>
          </div>
        </div>
        <div className="dialog-body" style={{ maxHeight: 560, overflowY: 'auto', paddingRight: 8 }}>
          <section style={{ marginBottom: 20 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Appearance</h2>
            <div className="setting-row">
              <span>Theme</span>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => set('theme', t.id)}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 8,
                      border: `2px solid ${values.theme === t.id ? 'var(--accent-strong)' : 'transparent'}`,
                      background: t.accent,
                      cursor: 'pointer',
                      padding: 0,
                    }}
                    title={t.name}
                  />
                ))}
              </div>
            </div>
            <div className="setting-row">
              <span>Appearance mode</span>
              <select
                className="select-input"
                value={values.appearance}
                onChange={(e) => set('appearance', e.target.value)}
                style={{ width: 140, marginLeft: 'auto' }}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>
          </section>

          <section style={{ marginBottom: 20 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Editor</h2>
            <div className="setting-row">
              <span>Editor font</span>
              <select
                className="select-input"
                value={values.editorFont}
                onChange={(e) => set('editorFont', e.target.value)}
                style={{ width: 200, marginLeft: 'auto' }}
              >
                {FONTS.map((f) => (
                  <option key={f.family} value={f.family}>{f.label}</option>
                ))}
                <option value={CUSTOM_FONT_FAMILY}>{CUSTOM_FONT_FAMILY}</option>
              </select>
            </div>
            <div className="setting-row">
              <span>Fallback font</span>
              <select
                className="select-input"
                value={values.fallbackFont}
                onChange={(e) => set('fallbackFont', e.target.value)}
                style={{ width: 200, marginLeft: 'auto' }}
              >
                {FONTS.filter((f) => f.category !== 'system').map((f) => (
                  <option key={f.family} value={f.family}>{f.label}</option>
                ))}
              </select>
            </div>
            <div className="setting-row">
              <span>Font size</span>
              <input
                className="text-input"
                type="number"
                min={11}
                max={48}
                value={String(values.fontSize)}
                onChange={(e) => set('fontSize', Math.max(11, Math.min(48, parseInt(e.target.value, 10) || 11)))}
                style={{ width: 80, marginLeft: 'auto' }}
              />
            </div>
            <div className="setting-row">
              <span>Line height</span>
              <input
                className="text-input"
                type="number"
                min={1.1}
                max={2.8}
                step={0.1}
                value={String(values.lineHeight)}
                onChange={(e) => set('lineHeight', Math.max(1.1, Math.min(2.8, parseFloat(e.target.value) || 1.1)))}
                style={{ width: 80, marginLeft: 'auto' }}
              />
            </div>
            <div className="setting-toggle">
              <span>Ligatures</span>
              <button
                className={`badge ${values.ligatures ? 'on' : ''}`}
                onClick={() => set('ligatures', !values.ligatures)}
              >
                {values.ligatures ? 'on' : 'off'}
              </button>
            </div>
            <div className="setting-toggle">
              <span>Kerning</span>
              <button
                className={`badge ${values.kerning ? 'on' : ''}`}
                onClick={() => set('kerning', !values.kerning)}
              >
                {values.kerning ? 'on' : 'off'}
              </button>
            </div>
          </section>

          <section style={{ marginBottom: 20 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Transliteration</h2>
            <div className="setting-toggle">
              <span>Enabled</span>
              <button
                className={`badge ${values.transliteration.enabled ? 'on' : ''}`}
                onClick={() => set('transliteration', { ...values.transliteration, enabled: !values.transliteration.enabled })}
              >
                {values.transliteration.enabled ? 'on' : 'off'}
              </button>
            </div>
            <div className="setting-row">
              <span>Target language</span>
              <select
                className="select-input"
                value={values.transliteration.target}
                onChange={(e) => set('transliteration', { ...values.transliteration, target: e.target.value as TranslitTarget })}
                style={{ width: 160, marginLeft: 'auto' }}
              >
                {TRANSLIT_TARGETS.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="setting-toggle">
              <span>Auto-commit on type</span>
              <button
                className={`badge ${values.transliteration.autoCommit ? 'on' : ''}`}
                onClick={() => set('transliteration', { ...values.transliteration, autoCommit: !values.transliteration.autoCommit })}
              >
                {values.transliteration.autoCommit ? 'on' : 'off'}
              </button>
            </div>
            <div className="setting-toggle">
              <span>Show suggestions</span>
              <button
                className={`badge ${values.transliteration.showSuggestions ? 'on' : ''}`}
                onClick={() => set('transliteration', { ...values.transliteration, showSuggestions: !values.transliteration.showSuggestions })}
              >
                {values.transliteration.showSuggestions ? 'on' : 'off'}
              </button>
            </div>
          </section>

          <section style={{ marginBottom: 20 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Text &amp; direction</h2>
            <div className="setting-row">
              <span>Numerals</span>
              <select
                className="select-input"
                value={values.numerals}
                onChange={(e) => set('numerals', e.target.value as any)}
                style={{ width: 160, marginLeft: 'auto' }}
              >
                {NUMERALS.map((n) => (
                  <option key={n.id} value={n.id}>{n.label}</option>
                ))}
              </select>
            </div>
            <div className="setting-row">
              <span>Writing direction</span>
              <select
                className="select-input"
                value={values.writingDirection}
                onChange={(e) => set('writingDirection', e.target.value as any)}
                style={{ width: 140, marginLeft: 'auto' }}
              >
                <option value="auto">Automatic</option>
                <option value="ltr">Left to Right</option>
                <option value="rtl">Right to Left</option>
              </select>
            </div>
            <div className="setting-toggle">
              <span>Responsive text sizing</span>
              <button
                className={`badge ${values.responsiveTextSizing ? 'on' : ''}`}
                onClick={() => set('responsiveTextSizing', !values.responsiveTextSizing)}
              >
                {values.responsiveTextSizing ? 'on' : 'off'}
              </button>
            </div>
            <div className="setting-toggle">
              <span>Highlight diacritics</span>
              <button
                className={`badge ${values.highlightDiacritics ? 'on' : ''}`}
                onClick={() => set('highlightDiacritics', !values.highlightDiacritics)}
              >
                {values.highlightDiacritics ? 'on' : 'off'}
              </button>
            </div>
          </section>

          <section style={{ marginBottom: 20 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Cloud sync</h2>
            <div className="setting-toggle">
              <span>Enabled</span>
              <button
                className={`badge ${values.sync.enabled ? 'on' : ''}`}
                onClick={() => set('sync', { ...values.sync, enabled: !values.sync.enabled })}
              >
                {values.sync.enabled ? 'on' : 'off'}
              </button>
            </div>
            <div className="setting-toggle">
              <span>Auto sync</span>
              <button
                className={`badge ${values.sync.autoSync ? 'on' : ''}`}
                onClick={() => set('sync', { ...values.sync, autoSync: !values.sync.autoSync })}
              >
                {values.sync.autoSync ? 'on' : 'off'}
              </button>
            </div>
            <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                className="small-btn"
                onClick={async () => {
                  const folder = await window.nexa.sync.chooseFolder();
                  if (folder) {
                    set('sync', { ...values.sync, folder, enabled: true });
                  }
                }}
              >
                <FolderOpen size={13} /> Choose sync folder
              </button>
              {values.sync.folder && (
                <button
                  className="small-btn"
                  onClick={() => void window.nexa.sync.openFolder(values.sync.folder || undefined)}
                >
                  <FolderOpen size={13} /> Open sync folder
                </button>
              )}
              <button
                className="small-btn"
                title="Sync now using the saved sync folder"
                onClick={() => void window.nexa.sync.run()}
              >
                <RefreshCw size={13} /> Sync now
              </button>
            </div>
            {values.sync.folder ? (
              <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                <span style={{ fontWeight: 600 }}>Sync folder:</span> {values.sync.folder}
              </div>
            ) : (
              <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--text-faint)' }}>
                No sync folder chosen yet. Pick one of the detected cloud folders below, or choose a folder.
              </div>
            )}
            {syncStatus && (
              <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--text-faint)' }}>
                Sync status: {syncStatus.state}
                {syncStatus.lastSyncAt ? ` · last synced ${new Date(syncStatus.lastSyncAt).toLocaleString()}` : ''}
                {syncStatus.message ? ` · ${syncStatus.message}` : ''}
              </div>
            )}
            {cloudFolders.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <div className="field-label" style={{ marginBottom: 4 }}>Detected cloud folders — click to use</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {cloudFolders.map((f: any) => (
                    <button
                      key={f.path}
                      className="small-btn"
                      title={`${f.provider}: ${f.path}`}
                      onClick={() => set('sync', { ...values.sync, folder: f.suggestedPath, enabled: true })}
                    >
                      <Cloud size={13} /> {f.provider}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="setting-note">
              Notes are saved as Markdown files named by note ID inside the sync folder; the note title is stored inside each file's front matter. Saving a note automatically syncs it. Press Save after changing the folder.
            </div>
          </section>

          {updates && (
            <section style={{ marginBottom: 20 }}>
              <h2 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Updates</h2>
              <div className="setting-row">
                <span>Nexanasikh {updates.current}</span>
                <button
                  className="small-btn"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => window.nexa.updates.act(updates.action)}
                >
                  {updates.button}
                </button>
              </div>
              <div className="setting-note" role="status">
                {updates.text || 'Downloads the newest version from GitHub and opens the installer.'}
              </div>
            </section>
          )}
        </div>
        <div className="dialog-actions">
          <button className="small-btn" onClick={onClose}>Cancel</button>
          <button className="icon-btn primary" style={{ width: 'auto', padding: '0 14px', gap: 6, display: 'inline-flex', alignItems: 'center' }} onClick={handleSave}>
            <Save size={14} /> Save
          </button>
        </div>
      </div>
    </div>
  );
}
