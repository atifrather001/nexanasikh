import React, { useEffect, useState } from 'react';
import type { Note } from '../types';
import { buildPreviewHtml } from '../lib/htmlDoc';
import { buildPalette, resolveColorMode } from '../lib/themes';
import { resolveDirection } from '../lib/direction';
import { withoutHighlightTags } from '../lib/highlight';

interface PreviewProps {
  visible: boolean;
  note: Note | null;
  settings: any;
  theme: string;
}

function Preview({ visible, note, settings, theme }: PreviewProps) {
  const [html, setHtml] = useState('');

  useEffect(() => {
    if (!note) {
      setHtml('');
      return;
    }
    const mode = resolveColorMode(settings.appearance);
    const palette = buildPalette(theme, mode);
    const direction = resolveDirection(withoutHighlightTags(note.content || ''), settings.writingDirection);
    const doc = buildPreviewHtml({
      title: note.title || 'Untitled',
      markdown: note.content || '',
      previewTheme: settings.previewTheme || 'Bulaq',
      customCSS: settings.customCSS || null,
      palette,
      mode,
      direction,
      numerals: settings.numerals || 'western',
    });
    setHtml(doc);
  }, [
    note?.content,
    note?.title,
    theme,
    settings.appearance,
    settings.previewTheme,
    settings.writingDirection,
    settings.numerals,
    settings.customCSS,
  ]);

  return (
    <section
      className="preview-surface"
      style={{ display: visible ? 'flex' : 'none' }}
    >
      {note ? (
        <iframe
          className="preview-frame"
          title="Preview"
          srcDoc={html}
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        />
      ) : (
        <div className="empty-state">Nothing to preview yet.</div>
      )}
    </section>
  );
}

export default Preview;
