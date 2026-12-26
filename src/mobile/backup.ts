import type { Note } from '../types';
import { isSafeId } from './noteFile';

export function makeBackup(notes: Note[]): string {
  return JSON.stringify({ app: 'Nexanasikh', version: 1, savedAt: new Date().toISOString(), notes }, null, 1);
}

/** The notes in a backup that are missing here or newer than the copy here. */
export function readBackup(text: string, current: Note[]): Note[] {
  let data: any;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    data = null;
  }
  if (data?.app !== 'Nexanasikh' || !Array.isArray(data.notes)) throw new Error('This is not a Nexanasikh backup file.');
  const here = new Map(current.map((note) => [note.id, note]));
  const date = (value: unknown) =>
    new Date(typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : 0).toISOString();
  const found = new Map<string, Note>();
  for (const n of data.notes) {
    if (!n || !isSafeId(n.id) || typeof n.content !== 'string') continue;
    const note: Note = {
      id: n.id,
      title: typeof n.title === 'string' && n.title.trim() ? n.title.trim().slice(0, 200) : 'Untitled',
      content: n.content,
      created: date(n.created),
      updated: date(n.updated),
      deleted: n.deleted === true,
      deletedAt: typeof n.deletedAt === 'string' ? n.deletedAt : null,
    };
    const old = here.get(note.id);
    if (!old || Date.parse(old.updated) < Date.parse(note.updated)) found.set(note.id, note);
  }
  return [...found.values()];
}
