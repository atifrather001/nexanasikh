'use strict';

/**
 * Two-way, file-level sync between the local library and a cloud-synced folder.
 *
 * Design goals:
 *  - Never silently lose text: when both sides changed since the last sync, the
 *    newer note wins and the other version is preserved as a conflict copy.
 *  - Tombstones (deleted notes) participate in sync like any other note, so a
 *    deletion propagates without needing a central server.
 *  - Only files containing a Nexanasikh front-matter id are touched.
 */

const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const storage = require('./storage.cjs');

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function emptyState() {
  return { version: 1, notes: {} };
}

function normalizeState(input) {
  const state = emptyState();
  if (input && typeof input === 'object' && input.notes && typeof input.notes === 'object') {
    for (const [id, value] of Object.entries(input.notes)) {
      if (!storage.isSafeId(id) || !value || typeof value !== 'object') continue;
      state.notes[id] = {
        hash: typeof value.hash === 'string' ? value.hash : null,
        updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : 0,
      };
    }
  }
  return state;
}

async function readDirNotes(dir) {
  const map = new Map();
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error && error.code === 'ENOENT') return map;
    throw error;
  }
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.toLowerCase().endsWith(storage.NOTE_EXT)) continue;
    if (entry.name.startsWith('.')) continue;
    const file = path.join(dir, entry.name);
    try {
      const raw = await fsp.readFile(file, 'utf8');
      if (!storage.hasOwnFrontmatterId(raw)) continue;
      const note = storage.parseNote(raw, {});
      const serialized = storage.serializeNote(note);
      map.set(note.id, {
        file,
        note,
        hash: sha256(serialized),
        updatedAt: Date.parse(note.updated) || 0,
      });
    } catch {
      // Ignore files that cannot be read or parsed; they are not our notes.
    }
  }
  return map;
}

async function writeNote(dir, note) {
  await storage.writeFileAtomic(
    path.join(dir, `${note.id}${storage.NOTE_EXT}`),
    storage.serializeNote(note),
  );
}

function entryFor(note) {
  const serialized = storage.serializeNote(note);
  return {
    hash: sha256(serialized),
    updatedAt: Date.parse(note.updated) || 0,
  };
}

function makeConflictCopy(note) {
  const now = storage.nowIso();
  return {
    id: storage.newId(),
    title: `${note.title || 'Untitled'} (conflict copy)`,
    content: note.content || '',
    created: now,
    updated: now,
    deleted: false,
    deletedAt: null,
  };
}

/**
 * Synchronise two folders. Returns a new sync state plus statistics.
 * The caller persists the returned state.
 */
async function syncLibraries(localDir, remoteDir, stateInput) {
  if (!localDir || !remoteDir) throw new Error('Both local and remote folders are required');
  await storage.ensureDir(localDir);
  await storage.ensureDir(remoteDir);

  const state = normalizeState(stateInput);
  const local = await readDirNotes(localDir);
  const remote = await readDirNotes(remoteDir);
  const stats = { pulled: 0, pushed: 0, conflicts: 0, processed: 0, updatedAt: Date.now() };

  const ids = new Set([...local.keys(), ...remote.keys()]);

  for (const id of ids) {
    const left = local.get(id);
    const right = remote.get(id);
    const last = state.notes[id] ? state.notes[id].hash : null;
    let canonical = null;

    if (left && !right) {
      await writeNote(remoteDir, left.note);
      stats.pushed += 1;
      canonical = left;
    } else if (!left && right) {
      await writeNote(localDir, right.note);
      stats.pulled += 1;
      canonical = right;
    } else if (left && right) {
      if (left.hash === right.hash) {
        canonical = left;
      } else if (last && left.hash === last && right.hash !== last) {
        // Only the remote side changed.
        await writeNote(localDir, right.note);
        stats.pulled += 1;
        canonical = right;
      } else if (last && right.hash === last && left.hash !== last) {
        // Only the local side changed.
        await writeNote(remoteDir, left.note);
        stats.pushed += 1;
        canonical = left;
      } else {
        // Both sides changed, or this is the first sync of differing files.
        const leftWins = left.updatedAt > right.updatedAt
          ? true
          : right.updatedAt > left.updatedAt
            ? false
            : left.hash >= right.hash;
        const winner = leftWins ? left : right;
        const loser = leftWins ? right : left;
        await writeNote(localDir, winner.note);
        await writeNote(remoteDir, winner.note);
        if (leftWins) stats.pushed += 1;
        else stats.pulled += 1;

        if (!loser.note.deleted) {
          const conflict = makeConflictCopy(loser.note);
          await writeNote(localDir, conflict);
          await writeNote(remoteDir, conflict);
          state.notes[conflict.id] = entryFor(conflict);
          ids.add(conflict.id);
          stats.conflicts += 1;
        }
        canonical = winner;
      }
    }

    if (canonical) {
      state.notes[id] = {
        hash: canonical.hash,
        updatedAt: canonical.updatedAt,
      };
    }
    stats.processed += 1;
  }

  for (const id of Object.keys(state.notes)) {
    if (!ids.has(id)) delete state.notes[id];
  }

  return { state, stats };
}

module.exports = {
  sha256,
  emptyState,
  normalizeState,
  readDirNotes,
  syncLibraries,
  makeConflictCopy,
};
