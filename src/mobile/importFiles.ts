import type { Note } from '../types';
import { newId, parseFrontmatter } from './noteFile';

function decode(bytes: Uint8Array): string {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('Not a text file');
  return text.replace(/\r\n?/g, '\n');
}

/**
 * New notes from Markdown or text files written by other apps, titled from the
 * file names. `skipped` are files already here; `unreadable` are not text.
 */
export async function readTextFiles(files: File[], current: Note[]) {
  const notes: Note[] = [];
  const skipped: string[] = [];
  const unreadable: string[] = [];
  for (const file of files) {
    // iPhones and Macs can store آ in a file name as two characters.
    const name = file.name.normalize('NFC');
    let content: string;
    try {
      content = decode(new Uint8Array(await file.arrayBuffer()));
    } catch {
      unreadable.push(name);
      continue;
    }
    // A note file of this app starts with its own details, which are not text.
    const { meta, body } = parseFrontmatter(content);
    if (meta && 'id' in meta && 'deletedAt' in meta) content = body;
    const title = name.replace(/\.(?:md|markdown|mdown|txt|text)$/i, '').trim().slice(0, 200) || 'Untitled';
    if ([...current, ...notes].some((note) => !note.deleted && note.title === title && note.content === content)) {
      skipped.push(name);
      continue;
    }
    const date = new Date(file.lastModified || Date.now()).toISOString();
    notes.push({ id: newId(), title, content, created: date, updated: date, deleted: false, deletedAt: null });
  }
  return { notes, skipped, unreadable };
}
