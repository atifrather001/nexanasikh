'use strict';

/**
 * Nexanasikh note storage.
 *
 * Notes are plain Markdown files with a small JSON-valued YAML front matter
 * block. Keeping one note per file makes the library trivially syncable with
 * any folder-based cloud provider and easy to back up by hand.
 */

const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const NOTE_EXT = '.md';

function nowIso() {
  return new Date().toISOString();
}

function newId() {
  return crypto.randomUUID();
}

function isSafeId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id);
}

function stripBom(text) {
  return String(text ?? '').replace(/^\uFEFF/, '');
}

/**
 * Sanitize a note title into a filesystem-safe filename base.
 * Replaces path separators and control characters, collapses whitespace,
 * trims, and caps length. Falls back to "Untitled".
 */
function sanitizeTitle(title) {
  const base = String(title ?? 'Untitled')
    .replace(/[\u0000-\u001f\u007f-\u009f\/\\:*?\"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .trim();
  return base || 'Untitled';
}

/**
 * Build a unique filename in libraryDir for a given base (no extension).
 * Tries `base.md`, then `base (1).md`, `base (2).md`, ...
 */
async function uniqueFilename(libraryDir, base, excludeName = null) {
  const candidates = [`${base}${NOTE_EXT}`];
  let n = 1;
  while (n < 100) {
    candidates.push(`${base} (${n})${NOTE_EXT}`);
    n += 1;
  }
  for (const name of candidates) {
    if (excludeName && name === excludeName) return name;
    try {
      await fsp.access(path.join(libraryDir, name));
      // file exists, try next
    } catch {
      return name;
    }
  }
  // fallback: append a random suffix
  return `${base}-${crypto.randomUUID().slice(0, 8)}${NOTE_EXT}`;
}

/** True when a filename already follows the title-based naming scheme. */
function filenameMatchesTitle(fileName, title) {
  const expected = sanitizeTitle(title);
  const stem = String(fileName).replace(/\.md$/i, '');
  const m = /^(.*) \(\d+\)$/.exec(stem);
  const base = m ? m[1] : stem;
  return base === expected;
}

/**
 * Find the filename of a note by scanning frontmatter IDs.
 * Returns the filename (e.g. "My Note.md") or null if not found.
 */
async function findNoteFile(libraryDir, id) {
  await ensureDir(libraryDir);
  const entries = await fsp.readdir(libraryDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.toLowerCase().endsWith(NOTE_EXT)) continue;
    if (entry.name.startsWith('.')) continue;
    const file = path.join(libraryDir, entry.name);
    try {
      const raw = await fsp.readFile(file, 'utf8');
      const { meta } = parseFrontmatter(raw);
      if (meta && meta.id === id) return entry.name;
    } catch {
      // ignore unreadable files
    }
  }
  return null;
}

/**
 * Split a note file into front matter metadata and Markdown body.
 * Falls back to { meta: null, body } when no complete front matter block exists.
 */
function parseFrontmatter(raw) {
  const text = stripBom(raw);
  const lines = text.split(/\r?\n/);
  if (lines.length < 2 || lines[0].trim() !== '---') {
    return { meta: null, body: text };
  }
  let end = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === '---') {
      end = i;
      break;
    }
  }
  if (end === -1) {
    return { meta: null, body: text };
  }
  const meta = {};
  for (let i = 1; i < end; i += 1) {
    const line = lines[i];
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const valueText = match[2].trim();
    if (valueText === '') {
      meta[key] = '';
      continue;
    }
    try {
      meta[key] = JSON.parse(valueText);
    } catch {
      let value = valueText;
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      meta[key] = value;
    }
  }
  let body = lines.slice(end + 1).join('\n');
  if (body.startsWith('\n')) body = body.slice(1);
  return { meta, body };
}

function serializeNote(note) {
  const fields = [
    ['id', note.id],
    ['title', note.title || 'Untitled'],
    ['created', note.created || nowIso()],
    ['updated', note.updated || nowIso()],
    ['deleted', Boolean(note.deleted)],
    ['deletedAt', note.deletedAt || null],
  ];
  const frontmatter = fields
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n');
  return `---\n${frontmatter}\n---\n\n${note.content || ''}`;
}

function deriveTitle(content, fallback = 'Untitled') {
  const match = /^\s{0,3}#\s+(.+?)\s*#*\s*$/m.exec(content || '');
  if (match) {
    const title = match[1]
      .replace(/[*_`~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (title) return title.slice(0, 120);
  }
  return fallback;
}

function hasOwnFrontmatterId(raw) {
  const { meta } = parseFrontmatter(raw);
  return Boolean(meta && typeof meta.id === 'string' && isSafeId(meta.id));
}

/**
 * Parse raw note text into a note object.
 * `fallbackId` is used for plain Markdown files without Nexanasikh front matter.
 */
function parseNote(raw, fallback = {}) {
  const { meta, body } = parseFrontmatter(raw);
  const m = meta || {};
  const id = isSafeId(m.id) ? m.id : isSafeId(fallback.id) ? fallback.id : newId();
  const fallbackTitle = fallback.title || 'Untitled';
  const title =
    typeof m.title === 'string' && m.title.trim()
      ? m.title.trim().slice(0, 200)
      : deriveTitle(body, fallbackTitle);
  const created = typeof m.created === 'string' && !Number.isNaN(Date.parse(m.created))
    ? m.created
    : fallback.mtime || nowIso();
  const updated = typeof m.updated === 'string' && !Number.isNaN(Date.parse(m.updated))
    ? m.updated
    : fallback.mtime || nowIso();
  return {
    id,
    title,
    content: body,
    created,
    updated,
    deleted: m.deleted === true,
    deletedAt: typeof m.deletedAt === 'string' ? m.deletedAt : null,
  };
}

async function parseNoteFile(file, raw, stat) {
  const base = path.basename(file, path.extname(file));
  const fallback = {};
  if (isSafeId(base)) fallback.id = base;
  fallback.title = 'Untitled';
  fallback.mtime = stat && stat.mtime ? stat.mtime.toISOString() : undefined;
  return parseNote(stripBom(raw), fallback);
}

async function readNoteFile(file) {
  const [raw, stat] = await Promise.all([
    fsp.readFile(file, 'utf8'),
    fsp.stat(file),
  ]);
  return parseNoteFile(file, raw, stat);
}

async function ensureDir(dir) {
  await fsp.mkdir(dir, { recursive: true });
}

async function writeFileAtomic(file, data) {
  await ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
  await fsp.writeFile(tmp, data, 'utf8');
  await fsp.rename(tmp, file);
}

/**
 * Write a note to a title-based filename. Finds any existing file by ID to
 * preserve its filename; otherwise generates a unique filename from the
 * title. Writes the note exactly as-is (metadata preserved).
 */
async function writeNoteFile(libraryDir, note) {
  if (!note || typeof note !== 'object') throw new Error('Invalid note');
  if (!isSafeId(note.id)) throw new Error('Invalid note id');
  const existing = await findNoteFile(libraryDir, note.id);
  let fileName = existing;
  if (!fileName) {
    fileName = await uniqueFilename(libraryDir, sanitizeTitle(note.title));
  } else if (!filenameMatchesTitle(fileName, note.title)) {
    // Title changed (or legacy UUID filename): rename to the title-based name.
    fileName = await uniqueFilename(libraryDir, sanitizeTitle(note.title), existing);
  }
  await writeFileAtomic(path.join(libraryDir, fileName), serializeNote(note));
  if (existing && existing !== fileName) {
    await fsp.unlink(path.join(libraryDir, existing)).catch(() => {});
  }
  return { fileName, note };
}

/**
 * Rename legacy UUID-named files (and files whose name no longer matches
 * their title) to title-based filenames. Safe to call repeatedly.
 * Returns the number of files renamed.
 */
async function migrateFilenames(libraryDir) {
  await ensureDir(libraryDir);
  const entries = await fsp.readdir(libraryDir, { withFileTypes: true });
  let renamed = 0;
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.toLowerCase().endsWith(NOTE_EXT)) continue;
    if (entry.name.startsWith('.')) continue;
    const file = path.join(libraryDir, entry.name);
    try {
      const raw = await fsp.readFile(file, 'utf8');
      const { meta } = parseFrontmatter(raw);
      if (!meta || typeof meta.id !== 'string') continue;
      const title = typeof meta.title === 'string' && meta.title.trim() ? meta.title : 'Untitled';
      if (filenameMatchesTitle(entry.name, title)) continue;
      const note = parseNote(raw, {});
      await writeNoteFile(libraryDir, note);
      renamed += 1;
    } catch {
      // ignore unreadable or non-note files
    }
  }
  return renamed;
}

/** List every Markdown note in the library, including tombstones. */
async function listNotes(libraryDir) {
  await ensureDir(libraryDir);
  const entries = await fsp.readdir(libraryDir, { withFileTypes: true });
  const notes = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.toLowerCase().endsWith(NOTE_EXT)) continue;
    if (entry.name.startsWith('.')) continue;
    const file = path.join(libraryDir, entry.name);
    try {
      notes.push(await readNoteFile(file));
    } catch {
      // A file that vanished or became unreadable must not break the library.
    }
  }
  return notes;
}

async function saveNote(libraryDir, note, options = {}) {
  if (!note || typeof note !== 'object') throw new Error('Invalid note');
  if (!isSafeId(note.id)) throw new Error('Invalid note id');
  // Read existing file (by ID scan) to preserve created date.
  const existingFile = await findNoteFile(libraryDir, note.id);
  let previousCreated = null;
  if (existingFile) {
    try {
      const raw = await fsp.readFile(path.join(libraryDir, existingFile), 'utf8');
      const { meta } = parseFrontmatter(raw);
      if (meta && typeof meta.created === 'string') previousCreated = meta.created;
    } catch {
      // ignore read errors
    }
  }
  const now = nowIso();
  const saved = {
    id: note.id,
    title: typeof note.title === 'string' && note.title.trim() ? note.title : 'Untitled',
    content: typeof note.content === 'string' ? note.content : '',
    created: note.created || previousCreated || now,
    updated: options.preserveUpdated && note.updated ? note.updated : now,
    deleted: Boolean(note.deleted),
    deletedAt: note.deletedAt || null,
  };
  // Files are named by title, not ID. writeNoteFile finds the existing file
  // by ID (preserving filename across saves/renames) or creates a unique
  // title-based filename for new notes.
  await writeNoteFile(libraryDir, saved);
  return saved;
}

async function createNote(libraryDir, initial = {}) {
  const now = nowIso();
  const id = isSafeId(initial.id) ? initial.id : newId();
  const note = {
    id,
    title: typeof initial.title === 'string' && initial.title.trim() ? initial.title : 'Untitled',
    content: typeof initial.content === 'string' ? initial.content : '',
    created: now,
    updated: now,
    deleted: false,
    deletedAt: null,
  };
  await writeNoteFile(libraryDir, note);
  return note;
}

async function deleteNote(libraryDir, id) {
  if (!isSafeId(id)) throw new Error('Invalid note id');
  const fileName = await findNoteFile(libraryDir, id);
  if (!fileName) throw new Error('Note not found');
  const file = path.join(libraryDir, fileName);
  const note = await readNoteFile(file);
  const now = nowIso();
  const tombstone = { ...note, deleted: true, deletedAt: now, updated: now };
  await writeFileAtomic(file, serializeNote(tombstone));
  return tombstone;
}

/**
 * Import external Markdown/text files as new notes.
 * Our own front matter is stripped so imported notes do not inherit stale ids.
 */
async function importNotes(libraryDir, files) {
  const imported = [];
  for (const file of files || []) {
    try {
      const raw = await fsp.readFile(file, 'utf8');
      const { meta, body } = parseFrontmatter(raw);
      const fileTitle = path.basename(file, path.extname(file)).replace(/[-_]+/g, ' ').trim();
      const content = meta ? body : stripBom(raw);
      const title =
        (meta && typeof meta.title === 'string' && meta.title.trim()) ||
        deriveTitle(content, fileTitle || 'Untitled');
      const note = await createNote(libraryDir, { title, content });
      imported.push(note);
    } catch {
      // Skip files that cannot be read as UTF-8 text.
    }
  }
  return imported;
}

module.exports = {
  NOTE_EXT,
  nowIso,
  newId,
  isSafeId,
  parseFrontmatter,
  serializeNote,
  parseNote,
  parseNoteFile,
  hasOwnFrontmatterId,
  listNotes,
  saveNote,
  createNote,
  deleteNote,
  importNotes,
  writeFileAtomic,
  writeNoteFile,
  migrateFilenames,
  filenameMatchesTitle,
  ensureDir,
  deriveTitle,
  sanitizeTitle,
};
