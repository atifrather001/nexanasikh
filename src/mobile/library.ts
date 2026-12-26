/**
 * Notes on the phone: one Markdown file each in the app's Documents folder,
 * which the Files app shows under "Nexanasikh".
 */
import type { Note } from '../types';
import {
  NOTE_EXT,
  filenameMatchesTitle,
  newId,
  parseFrontmatter,
  parseNote,
  sanitizeTitle,
  serializeNote,
} from './noteFile';

export interface NoteFiles {
  list: () => Promise<{ name: string; mtime: number }[]>;
  read: (name: string) => Promise<string>;
  write: (name: string, text: string) => Promise<void>;
  /** Replaces `to` if it exists. */
  rename: (from: string, to: string) => Promise<void>;
  remove: (name: string) => Promise<void>;
}

const same = (name: string) => name.normalize('NFC').toLowerCase();

export class NoteLibrary {
  private names = new Map<string, string>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private files: NoteFiles) {}

  /** One file operation at a time, so an older save can't land on a newer one. */
  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }

  list(): Promise<Note[]> {
    return this.inTurn(async () => {
      const entries = await this.files.list();
      const read = await Promise.all(
        entries
          .filter(({ name }) => !name.startsWith('.') && name.toLowerCase().endsWith(NOTE_EXT))
          .map(async ({ name, mtime }) => {
            try {
              return { name, note: parseNote(await this.files.read(name), name, new Date(mtime).toISOString()) };
            } catch {
              return null; // One unreadable file must not hide the rest.
            }
          }),
      );
      this.names.clear();
      const notes: Note[] = [];
      for (const item of read) {
        if (!item) continue;
        // A copy made in the Files app has the same id as its original.
        if (this.names.has(item.note.id)) item.note.id = newId();
        this.names.set(item.note.id, item.name);
        notes.push(item.note);
      }
      notes.push(...(await this.recover(entries.map(({ name }) => name))));
      return notes;
    });
  }

  save(note: Note): Promise<void> {
    return this.inTurn(async () => {
      const old = this.names.get(note.id);
      const name = old && filenameMatchesTitle(old, note.title) ? old : this.freeName(note);
      const draft = `.${note.id}.tmp`;
      await this.files.write(draft, serializeNote(note));
      await this.files.rename(draft, name);
      this.names.set(note.id, name);
      if (old && old !== name) await this.files.remove(old);
    });
  }

  private freeName(note: Note): string {
    const base = sanitizeTitle(note.title);
    const taken = new Set([...this.names].filter(([id]) => id !== note.id).map(([, name]) => same(name)));
    let name = `${base}${NOTE_EXT}`;
    for (let n = 1; taken.has(same(name)); n += 1) name = `${base} (${n})${NOTE_EXT}`;
    return name;
  }

  /**
   * Replacing a file removes the old one first. If the app was stopped just
   * then, the complete draft is the only copy left. A draft whose note still
   * exists may be half written, so it is dropped.
   */
  private async recover(names: string[]): Promise<Note[]> {
    const found: Note[] = [];
    for (const draft of names.filter((name) => /^\..+\.tmp$/.test(name))) {
      try {
        const raw = await this.files.read(draft);
        const id = draft.slice(1, -4);
        if (this.names.has(id) || parseFrontmatter(raw).meta?.id !== id) {
          await this.files.remove(draft);
          continue;
        }
        const note = parseNote(raw, draft, new Date().toISOString());
        const name = this.freeName(note);
        await this.files.rename(draft, name);
        this.names.set(id, name);
        found.push(note);
      } catch {
        // Left for the next start.
      }
    }
    return found;
  }
}
