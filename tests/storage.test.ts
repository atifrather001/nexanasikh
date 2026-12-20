import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const storage = require('../electron/storage.cjs');
const sync = require('../electron/sync.cjs');

const dirs: string[] = [];
function tmpDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const note = (id: string, title: string, content = 'body') => ({
  id,
  title,
  content,
  created: new Date().toISOString(),
  updated: new Date().toISOString(),
  deleted: false,
  deletedAt: null,
});

describe('title-based filenames', () => {
  it('creates notes named by title', async () => {
    const dir = tmpDir('nexa-store-');
    await storage.createNote(dir, { title: 'Welcome to Nexanasikh', content: 'hi' });
    expect(fs.readdirSync(dir)).toEqual(['Welcome to Nexanasikh.md']);
  });

  it('handles duplicate titles with numbered suffixes', async () => {
    const dir = tmpDir('nexa-store-');
    await storage.createNote(dir, { title: 'Same', content: '1' });
    await storage.createNote(dir, { title: 'Same', content: '2' });
    expect(fs.readdirSync(dir).sort()).toEqual(['Same (1).md', 'Same.md']);
  });

  it('sanitizes path characters from titles', async () => {
    const dir = tmpDir('nexa-store-');
    await storage.createNote(dir, { title: 'a/b:c*d?"e<f>g|h', content: 'x' });
    expect(fs.readdirSync(dir)).toEqual(['a b c d e f g h.md']);
  });

  it('renames file when title changes via saveNote', async () => {
    const dir = tmpDir('nexa-store-');
    const created = await storage.createNote(dir, { title: 'Old Name', content: 'hello' });
    await storage.saveNote(dir, { ...created, title: 'New Name' });
    expect(fs.readdirSync(dir)).toEqual(['New Name.md']);
    expect(fs.readFileSync(path.join(dir, 'New Name.md'), 'utf8')).toContain('hello');
  });

  it('migrates legacy UUID-named files to title-based names', async () => {
    const dir = tmpDir('nexa-store-');
    const legacy = [
      note('6dc24881-d267-4170-a85a-08ce8b2668f0', 'Welcome to Nexanasikh'),
      note('54f63480-eb17-4d9b-b44d-846e6ae30a7c', 'newTransliteration'),
      { ...note('bdf85d72-148d-4f00-82cd-2b6a02680eec', 'Untitled'), deleted: true, deletedAt: new Date().toISOString() },
    ];
    for (const n of legacy) {
      fs.writeFileSync(path.join(dir, `${n.id}.md`), storage.serializeNote(n));
    }
    const renamed = await storage.migrateFilenames(dir);
    expect(renamed).toBe(3);
    expect(fs.readdirSync(dir).sort()).toEqual([
      'Untitled.md',
      'Welcome to Nexanasikh.md',
      'newTransliteration.md',
    ]);
    // running migration again is a no-op
    expect(await storage.migrateFilenames(dir)).toBe(0);
  });

  it('deleteNote finds the file by frontmatter id', async () => {
    const dir = tmpDir('nexa-store-');
    const created = await storage.createNote(dir, { title: 'To Delete', content: '' });
    const tomb = await storage.deleteNote(dir, created.id);
    expect(tomb.deleted).toBe(true);
    expect(fs.readdirSync(dir)).toEqual(['To Delete.md']);
  });
});

describe('sync with title-based filenames', () => {
  it('pushes notes under title-based names to the sync folder', async () => {
    const local = tmpDir('nexa-local-');
    const remote = tmpDir('nexa-remote-');
    await storage.createNote(local, { title: 'Shared Note', content: 'سفر' });
    const result = await sync.syncLibraries(local, remote, sync.emptyState());
    expect(result.stats.pushed).toBe(1);
    expect(fs.readdirSync(remote)).toEqual(['Shared Note.md']);
  });

  it('migrates legacy UUID names in both folders before syncing', async () => {
    const local = tmpDir('nexa-local-');
    const remote = tmpDir('nexa-remote-');
    const n = note('54f63480-eb17-4d9b-b44d-846e6ae30a7c', 'newTransliteration', 'اردو');
    for (const dir of [local, remote]) {
      fs.writeFileSync(path.join(dir, `${n.id}.md`), storage.serializeNote(n));
    }
    await storage.migrateFilenames(local);
    await storage.migrateFilenames(remote);
    expect(fs.readdirSync(local)).toEqual(['newTransliteration.md']);
    expect(fs.readdirSync(remote)).toEqual(['newTransliteration.md']);
  });
});
