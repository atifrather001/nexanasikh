import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import type { Note } from '../src/types';
import { makeBackup, readBackup } from '../src/mobile/backup';
import { NoteLibrary, type NoteFiles } from '../src/mobile/library';
import { filenameMatchesTitle, parseNote, sanitizeTitle, serializeNote } from '../src/mobile/noteFile';

const desktop = createRequire(import.meta.url)('../electron/storage.cjs');
const time = '2026-12-26T00:00:00.000Z';
const note = (patch: Partial<Note> = {}): Note => ({
  id: 'a1', title: 'میری کتاب', content: '# سلام\n\nمتن', created: time, updated: time, deleted: false, deletedAt: null, ...patch,
});

function memory(initial: Record<string, string> = {}) {
  const disk = new Map(Object.entries(initial));
  const files: NoteFiles = {
    list: async () => [...disk.keys()].map((name) => ({ name, mtime: Date.parse(time) })),
    read: async (name) => disk.get(name)!,
    write: async (name, text) => void disk.set(name, text),
    rename: async (from, to) => { disk.set(to, disk.get(from)!); disk.delete(from); },
    remove: async (name) => void disk.delete(name),
  };
  return { disk, files };
}

describe('phone note files match the desktop', () => {
  it('writes and reads the same files', () => {
    for (const n of [note(), note({ content: '' }), note({ content: '\n\n---\nx: 1\n---\n' }), note({ title: 'a "b": c', deleted: true, deletedAt: time })]) {
      expect(serializeNote(n)).toBe(desktop.serializeNote(n));
      expect(parseNote(desktop.serializeNote(n), 'x.md', time)).toEqual(n);
    }
    for (const raw of ['# Plain *file*\ntext', '\uFEFF---\ntitle: \'Quoted\'\nid: z9\n---\r\nbody', '---\nno end', '', 'no heading', '---\ntitle: bare words\ncreated: nonsense\n---\n\nx']) {
      expect(parseNote(raw, 'plain.md', time)).toEqual(desktop.parseNote(raw, { id: 'plain', title: 'Untitled', mtime: time }));
    }
  });

  it('names files the same way', () => {
    for (const title of ['a/b:c', '  ', 'سلام', 'x'.repeat(200), 'Plan (2)']) {
      expect(sanitizeTitle(title)).toBe(desktop.sanitizeTitle(title));
      expect(filenameMatchesTitle('Plan (2).md', title)).toBe(desktop.filenameMatchesTitle('Plan (2).md', title));
    }
  });
});

describe('phone library', () => {
  it('keeps one file per note through edits and renames', async () => {
    const { disk, files } = memory();
    const library = new NoteLibrary(files);
    await library.save(note());
    await library.save(note({ id: 'b2' }));
    expect([...disk.keys()]).toEqual(['میری کتاب.md', 'میری کتاب (1).md']);
    // Not awaited in between, as when typing.
    await Promise.all([library.save(note({ title: 'New' })), library.save(note({ title: 'New', content: 'last' }))]);
    expect([...disk.keys()].sort()).toEqual(['New.md', 'میری کتاب (1).md'].sort());
    const again = await new NoteLibrary(files).list();
    expect(again.find((n) => n.id === 'a1')?.content).toBe('last');
  });

  it('keeps saving after a failed save', async () => {
    const { files } = memory();
    let fail = true;
    const library = new NoteLibrary({ ...files, write: async (name, text) => { if (fail) throw new Error('full'); await files.write(name, text); } });
    await expect(library.save(note())).rejects.toThrow('full');
    fail = false;
    await library.save(note());
    expect(await library.list()).toEqual([note()]);
  });

  it('recovers a draft only when it is the last copy', async () => {
    const lost = memory({ '.a1.tmp': serializeNote(note()) });
    expect(await new NoteLibrary(lost.files).list()).toEqual([note()]);
    expect([...lost.disk.keys()]).toEqual(['میری کتاب.md']);
    const kept = memory({ 'x.md': serializeNote(note()), '.a1.tmp': serializeNote(note({ content: 'half' })) });
    expect(await new NoteLibrary(kept.files).list()).toEqual([note()]);
    expect([...kept.disk.keys()]).toEqual(['x.md']);
  });

  it('shows a copied file as its own note', async () => {
    const { files } = memory({ 'a.md': serializeNote(note()), 'a 2.md': serializeNote(note()) });
    const notes = await new NoteLibrary(files).list();
    expect(new Set(notes.map((n) => n.id)).size).toBe(2);
  });
});

describe('phone backup', () => {
  const later = '2026-12-27T00:00:00.000Z';
  it('brings back missing and older notes, and leaves newer ones alone', () => {
    const backup = makeBackup([note(), note({ id: 'b2', updated: later }), note({ id: 'c3', deleted: true, deletedAt: time })]);
    expect(readBackup(backup, []).map((n) => n.id)).toEqual(['a1', 'b2', 'c3']);
    expect(readBackup(backup, [])[0]).toEqual(note());
    const here = [note({ updated: later, content: 'newer' }), note({ id: 'b2' }), note({ id: 'c3' })];
    expect(readBackup(backup, here).map((n) => n.id)).toEqual(['b2']);
  });

  it('refuses other files and skips damaged notes', () => {
    expect(() => readBackup('hello', [])).toThrow('not a Nexanasikh backup');
    expect(() => readBackup('{"notes":[]}', [])).toThrow('not a Nexanasikh backup');
    expect(readBackup(JSON.stringify({ app: 'Nexanasikh', notes: [null, { id: '../x', content: '' }, { id: 'ok', content: 'hi' }] }), []))
      .toEqual([note({ id: 'ok', title: 'Untitled', content: 'hi', created: new Date(0).toISOString(), updated: new Date(0).toISOString() })]);
  });
});
