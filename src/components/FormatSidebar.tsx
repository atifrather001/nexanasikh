import React from 'react';
import type { Note } from '../types';
import { HIGHLIGHT_COLORS } from '../lib/highlight';
import {
  Bold,
  Italic,
  Code,
  Eraser,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ListTodo,
  SquareCode,
  Strikethrough,
  Table,
  Underline,
  List,
  Quote,
  Minus,
  Link as LinkIcon,
  Image as ImageIcon,
  ListOrdered,
  FileDown,
  Save,
  Printer,
  FileCode,
  BookOpen,
  FileText,
  Download,
  Palette,
  Languages,
  AlignLeft,
  AlignRight,
  Type,
} from 'lucide-react';
import { BIDI_MARKS } from '../lib/direction';
import type { BidiMarkKey } from '../lib/direction';

interface FormatSidebarProps {
  visible: boolean;
  editorRef: React.RefObject<any>;
  activeNote: Note | null;
  settings: any;
  onSettingsChange: (patch: any) => void;
  onFormat: (action: string) => void;
  onExportWord?: () => void;
  onExportPdf?: () => void;
  onExportHtml?: () => void;
  onExportMd?: () => void;
  onExportPrint?: () => void;
  onSave?: () => void;
  onTransliterateSelection?: () => void;
  onOpenSettings?: () => void;
}

const markBtns: BidiMarkKey[] = [
  'lrm', 'rlm', 'alm', 'zwj', 'zwnj',
  'lre', 'rle', 'pdf', 'lro', 'rlo',
  'lri', 'rli', 'fsi', 'pdi',
];

function FormatSidebar({
  visible,
  editorRef,
  activeNote,
  settings,
  onSettingsChange,
  onFormat,
  onExportWord,
  onExportPdf,
  onExportHtml,
  onExportMd,
  onExportPrint,
  onSave,
  onTransliterateSelection,
  onOpenSettings,
}: FormatSidebarProps) {
  if (!visible) return null;

  const insertBidiMark = (key: BidiMarkKey) => {
    const api = (editorRef.current as any)?.insertText;
    if (api) api(BIDI_MARKS[key]);
  };

  const toggleDirection = (dir: 'ltr' | 'rtl' | 'auto') => {
    onSettingsChange({ writingDirection: dir });
  };

  const fontStack = settings.editorFont || 'Noto Naskh Arabic';
  const fallbackFont = settings.fallbackFont || 'Noto Serif';

  const btn = (title: string, Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>, onClick: () => void, active = false) => (
    <button
      key={title}
      className="icon-btn"
      title={title}
      // Keep the text selected in the editor.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      aria-label={title}
      style={{
        width: 36,
        height: 34,
        padding: 0,
        display: 'grid',
        placeItems: 'center',
        background: active ? 'var(--accent-soft-2)' : 'var(--bg-elev-2)',
        border: `1px solid ${active ? 'var(--accent-strong)' : 'var(--border)'}`,
        color: active ? 'var(--accent-strong)' : 'var(--text)',
      }}
    >
      <Icon size={16} strokeWidth={1.7} />
    </button>
  );

  return (
    <aside className="sidebar format-sidebar">
      <div className="sidebar-header">
        <Palette size={14} style={{ color: 'var(--accent)' }} />
        <span className="sidebar-title">Format</span>
      </div>
      <div className="sidebar-body">
        <div className="sidebar-section-title">Markdown</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 10 }}>
          {btn('Bold', Bold, () => onFormat('format.bold'))}
          {btn('Italic', Italic, () => onFormat('format.italic'))}
          {btn('Underline', Underline, () => onFormat('format.underline'))}
          {btn('Strikethrough', Strikethrough, () => onFormat('format.strikethrough'))}
          {btn('Heading 1', Heading1, () => onFormat('format.heading1'))}
          {btn('Heading 2', Heading2, () => onFormat('format.heading2'))}
          {btn('Heading 3', Heading3, () => onFormat('format.heading3'))}
          {btn('Highlight', Highlighter, () => onFormat('format.highlight'))}
          {btn('Bulleted list', List, () => onFormat('format.bulletList'))}
          {btn('Numbered list', ListOrdered, () => onFormat('format.numberedList'))}
          {btn('Checklist', ListTodo, () => onFormat('format.taskList'))}
          {btn('Blockquote', Quote, () => onFormat('format.blockquote'))}
          {btn('Link', LinkIcon, () => onFormat('format.link'))}
          {btn('Image', ImageIcon, () => onFormat('format.image'))}
          {btn('Table', Table, () => onFormat('format.table'))}
          {btn('Horizontal rule', Minus, () => onFormat('format.hr'))}
          {btn('Inline code', Code, () => onFormat('format.inlineCode'))}
          {btn('Code block', SquareCode, () => onFormat('format.codeBlock'))}
          {btn('Clear formatting', Eraser, () => onFormat('format.clear'))}
        </div>

        <div className="highlight-colors" role="group" aria-label="Highlight colour">
          <span>Highlight</span>
          {[...HIGHLIGHT_COLORS, 'theme', 'none'].map((color) => {
            const label = { theme: 'Highlight in the theme colour', none: 'Remove highlight' }[color] ?? `Highlight in ${color}`;
            return (
              <button
                key={color}
                className={`highlight-color hl-${color}`}
                title={label}
                aria-label={label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onFormat(`format.highlight.${color}`)}
              />
            );
          })}
        </div>

        <div className="setting-toggle" style={{ marginBottom: 8, fontSize: 12 }}>
          <span>Show formatting</span>
          <button
            className={`badge ${settings.liveFormatting ? 'on' : ''}`}
            title="Show formatted text in the editor, with the Markdown symbols only on the line you're editing"
            onClick={() => onSettingsChange({ liveFormatting: !settings.liveFormatting })}
          >
            {settings.liveFormatting ? 'on' : 'off'}
          </button>
        </div>

        <button className="rich-btn" onClick={() => onTransliterateSelection?.()} title="Transliterate selected text with the current target language">
          <Languages size={14} /> Transliterate selection
        </button>

        {activeNote && (
          <div style={{ marginBottom: 10 }}>
            <div className="sidebar-section-title">Export</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
              <button
                className="rich-btn"
                onClick={() => onExportWord?.()}
                title="Export to Microsoft Word (.docx)"
              >
                <FileDown size={13} /> Word (.docx)
              </button>
              <button
                className="rich-btn"
                onClick={() => onExportPdf?.()}
                title="Export to PDF (.pdf)"
              >
                <FileText size={13} /> PDF (.pdf)
              </button>
              <button
                className="rich-btn"
                onClick={() => onExportHtml?.()}
                title="Export to HTML (.html)"
              >
                <BookOpen size={13} /> HTML (.html)
              </button>
              <button
                className="rich-btn"
                onClick={() => onExportMd?.()}
                title="Export to Markdown (.md)"
              >
                <FileCode size={13} /> Markdown (.md)
              </button>
            </div>
          </div>
        )}
        {activeNote && (
          <button className="rich-btn" style={{ marginTop: 6 }} onClick={() => onSave?.()}>
            <Save size={13} /> Save As…
          </button>
        )}
        <div style={{ marginTop: 4 }}>
          <button
            className="rich-btn"
            onClick={() => onExportPrint?.()}
            title="Print current note"
          >
            <Printer size={13} /> Print
          </button>
        </div>

        <div className="sidebar-divider" />
        <div className="sidebar-section-title">Writing direction</div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
          <button
            className="dir-btn"
            data-active={settings.writingDirection === 'auto'}
            onClick={() => toggleDirection('auto')}
            title="Detect direction automatically"
          >
            Auto
          </button>
          <button
            className="dir-btn"
            data-active={settings.writingDirection === 'ltr'}
            onClick={() => toggleDirection('ltr')}
            title="Left to right"
          >
            <AlignLeft size={13} /> LTR
          </button>
          <button
            className="dir-btn"
            data-active={settings.writingDirection === 'rtl'}
            onClick={() => toggleDirection('rtl')}
            title="Right to left"
          >
            <AlignRight size={13} /> RTL
          </button>
        </div>

        <div className="sidebar-divider" />
        <div className="sidebar-section-title">Directional marks</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 10 }}>
          {markBtns.map((key) => (
            <button
              key={key}
              className="icon-btn"
              title={`Insert ${key.toUpperCase()} directional mark`}
              onClick={() => insertBidiMark(key)}
              aria-label={key.toUpperCase()}
              style={{
                height: 30,
                padding: 0,
                display: 'grid',
                placeItems: 'center',
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: 0.02,
                border: '1px solid var(--border)',
                background: 'var(--bg-elev-2)',
                color: 'var(--text-muted)',
                borderRadius: 8,
              }}
            >
              {key.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="sidebar-divider" />
        <div className="sidebar-section-title">Typography</div>
        <div className="field-row" style={{ marginBottom: 8 }}>
          <label className="field-label">Editor font</label>
          <div className="font-chip" title={fontStack}>
            <span className="font-swatch" style={{ fontFamily: fontStack }}>{fontStack[0]}</span>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fontStack}</span>
          </div>
          <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-muted)' }}>
            Fallback: {fallbackFont}
          </div>
        </div>

        <div className="setting-toggle">
          <span>Ligatures</span>
          <button
            className={`badge ${settings.ligatures ? 'on' : ''}`}
            onClick={() => onSettingsChange({ ligatures: !settings.ligatures })}
          >
            {settings.ligatures ? 'on' : 'off'}
          </button>
        </div>
        <div className="setting-toggle">
          <span>Kerning</span>
          <button
            className={`badge ${settings.kerning ? 'on' : ''}`}
            onClick={() => onSettingsChange({ kerning: !settings.kerning })}
          >
            {settings.kerning ? 'on' : 'off'}
          </button>
        </div>
        <div className="setting-toggle">
          <span>Diacritics</span>
          <button
            className={`badge ${settings.highlightDiacritics ? 'on' : ''}`}
            onClick={() => onSettingsChange({ highlightDiacritics: !settings.highlightDiacritics })}
          >
            {settings.highlightDiacritics ? 'on' : 'off'}
          </button>
        </div>
        <div className="setting-toggle">
          <span>Responsive sizing</span>
          <button
            className={`badge ${settings.responsiveTextSizing ? 'on' : ''}`}
            onClick={() => onSettingsChange({ responsiveTextSizing: !settings.responsiveTextSizing })}
          >
            {settings.responsiveTextSizing ? 'on' : 'off'}
          </button>
        </div>

        <button className="rich-btn" style={{ marginTop: 10 }} onClick={() => onOpenSettings?.()}>
          <Type size={14} /> All settings…
        </button>
      </div>
    </aside>
  );
}

export default FormatSidebar;
