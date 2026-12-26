import type { Note, Settings } from '../types';
import { resolveDirection } from '../lib/direction';
import { withoutHighlightTags } from '../lib/highlight';
import { buildDocumentHtml, escapeHtml } from '../lib/htmlDoc';
import { renderMarkdown } from '../lib/markdown';
import { PAPER_PALETTE } from '../lib/themes';

const EXTRA_CSS = `
@media screen { .page { padding: 24px 20px; } }
.note + .note { margin-top: 3em; padding-top: 2em; border-top: 1px solid #bbb; }
.note-date { color: #777; font-size: .8em; }
@media print { .note + .note { break-before: page; margin-top: 0; padding-top: 0; border-top: 0; } }
`;

/**
 * One page with every note that isn't in the trash, newest first. A web page,
 * because the iPhone's own viewer sets Urdu in a Word file from left to right.
 * `fonts` maps the font files the page needs to base64.
 */
export function makeReadableCopy(notes: Note[], settings: Settings, fonts: Record<string, string>): string {
  const kept = notes.filter((note) => !note.deleted).sort((a, b) => b.updated.localeCompare(a.updated));
  if (kept.length === 0) throw new Error('There are no notes to save yet.');
  const articles = kept.map((note, i) => {
    const direction = resolveDirection(withoutHighlightTags(`${note.title}\n${note.content}`), settings.writingDirection);
    const date = new Date(note.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const title = note.title && note.title !== 'Untitled' ? `<h1 dir="auto">${escapeHtml(note.title)}</h1>\n` : '';
    // Every note numbers its footnotes from 1.
    const content = renderMarkdown(note.content, true).replace(/(\sid="|\shref="#)(fn(?:ref)?\d)/g, `$1note${i + 1}-$2`);
    return `<article class="note" dir="${direction}" lang="${direction === 'rtl' ? 'ur' : 'en'}">
${title}<p class="note-date"><bdi>${date}</bdi></p>
${content}
</article>`;
  });
  return buildDocumentHtml({
    title: 'Nexanasikh notes',
    markdown: '',
    content: articles.join('\n'),
    previewTheme: settings.previewTheme,
    customCSS: EXTRA_CSS,
    // For reading and printing anywhere, so always on a light page.
    palette: PAPER_PALETTE,
    mode: 'light',
    direction: 'ltr',
    numerals: settings.numerals,
    fontEmbed: fonts,
    forExport: true,
  });
}
