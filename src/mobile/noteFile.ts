/**
 * The note file format of electron/storage.cjs, for the phone. Notes written on
 * either side open on the other; tests/mobileNotes.test.ts compares the two.
 */
import type { Note } from '../types';

export const NOTE_EXT = '.md';

export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function isSafeId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id);
}

export function sanitizeTitle(title: string): string {
  const base = String(title ?? 'Untitled')
    .replace(/[\u0000-\u001f\u007f-\u009f/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .trim();
  return base || 'Untitled';
}

export function filenameMatchesTitle(fileName: string, title: string): boolean {
  const stem = fileName.replace(/\.md$/i, '');
  const numbered = /^(.*) \(\d+\)$/.exec(stem);
  return (numbered ? numbered[1] : stem) === sanitizeTitle(title);
}

export function parseFrontmatter(raw: string): { meta: Record<string, unknown> | null; body: string } {
  const text = raw.replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  const end = lines[0].trim() === '---' ? lines.findIndex((line, i) => i > 0 && line.trim() === '---') : -1;
  if (end === -1) return { meta: null, body: text };
  const meta: Record<string, unknown> = {};
  for (const line of lines.slice(1, end)) {
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!match) continue;
    const value = match[2].trim();
    try {
      meta[match[1]] = value === '' ? '' : JSON.parse(value);
    } catch {
      const quoted = /^"(.*)"$|^'(.*)'$/.exec(value);
      meta[match[1]] = quoted ? quoted[1] ?? quoted[2] : value;
    }
  }
  let body = lines.slice(end + 1).join('\n');
  if (body.startsWith('\n')) body = body.slice(1);
  return { meta, body };
}

export function serializeNote(note: Note): string {
  const now = new Date().toISOString();
  const fields: [string, unknown][] = [
    ['id', note.id],
    ['title', note.title || 'Untitled'],
    ['created', note.created || now],
    ['updated', note.updated || now],
    ['deleted', Boolean(note.deleted)],
    ['deletedAt', note.deletedAt || null],
  ];
  const frontmatter = fields.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join('\n');
  return `---\n${frontmatter}\n---\n\n${note.content || ''}`;
}

function deriveTitle(content: string): string {
  const match = /^\s{0,3}#\s+(.+?)\s*#*\s*$/m.exec(content);
  const title = match ? match[1].replace(/[*_`~]/g, '').replace(/\s+/g, ' ').trim() : '';
  return title ? title.slice(0, 120) : 'Untitled';
}

export function parseNote(raw: string, fileName: string, mtime: string): Note {
  const { meta, body } = parseFrontmatter(raw);
  const m = meta || {};
  const base = fileName.replace(/\.md$/i, '');
  const date = (value: unknown) =>
    typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : mtime;
  return {
    id: isSafeId(m.id) ? m.id : isSafeId(base) ? base : newId(),
    title: typeof m.title === 'string' && m.title.trim() ? m.title.trim().slice(0, 200) : deriveTitle(body),
    content: body,
    created: date(m.created),
    updated: date(m.updated),
    deleted: m.deleted === true,
    deletedAt: typeof m.deletedAt === 'string' ? m.deletedAt : null,
  };
}
