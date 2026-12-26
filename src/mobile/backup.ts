import type { Note } from '../types';
import { isSafeId, newId } from './noteFile';

export function makeBackup(notes: Note[]): string {
  return JSON.stringify({ app: 'Nexanasikh', version: 1, savedAt: new Date().toISOString(), notes }, null, 1);
}

/**
 * The notes to store from a backup: those missing here, newer than the copy
 * here, or in the trash here. Nothing that is only in the trash is overwritten.
 */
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
    if (old?.deleted && !note.deleted) {
      // Moving a note to the trash makes it newer than the backup, but it was
      // chosen to come back. `updated` is new so that the desktop app agrees.
      const same = old.content === note.content && old.title === note.title;
      const copy = current.some((n) => !n.deleted && n.title === note.title && n.content === note.content);
      if (same) found.set(note.id, { ...note, updated: new Date().toISOString() });
      else if (!copy) {
        const id = newId();
        found.set(id, { ...note, id });
      }
      continue;
    }
    if (!old || Date.parse(old.updated) < Date.parse(note.updated)) found.set(note.id, note);
  }
  return [...found.values()];
}

/** Which version of each note the last backup file holds: note id -> `updated`. */
export type BackupRecord = Record<string, string>;

export function recordBackup(notes: Note[], record: BackupRecord = {}): BackupRecord {
  return { ...record, ...Object.fromEntries(notes.map((note) => [note.id, note.updated])) };
}

/**
 * Notes that are new or changed since the last backup. Compared one by one, not
 * by time, because notes from another app keep their old dates.
 */
export function notesToBackUp(notes: Note[], record: BackupRecord): Note[] {
  return notes.filter((note) => {
    if (record[note.id] === note.updated) return false;
    // Written and thrown away between two backups, or still empty.
    if (!record[note.id] && (note.deleted || !(note.content.trim() || (note.title && note.title !== 'Untitled')))) return false;
    return true;
  });
}
