/**
 * Notes in a web browser's IndexedDB. iPhones drop the connection when the
 * page has been in the background, so every step can reconnect and try again.
 *
 * The database and its records are the ones Capacitor's Filesystem plugin
 * makes, which never reconnects; notes saved with it still open.
 */
import type { NoteFiles } from './library';

const STORE = 'FileStorage';
const FOLDER = '/DOCUMENTS';
const pathOf = (name: string) => `${FOLDER}/${name}`;

let connection: Promise<IDBDatabase> | null = null;

function connect(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('Disc', 1);
    const timer = setTimeout(() => reject(new Error('The storage on this device is not answering.')), 5000);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'path' }).createIndex('by_folder', 'folder');
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      clearTimeout(timer);
      const db = request.result;
      db.onclose = () => { connection = null; };
      resolve(db);
    };
  });
  return connection;
}

/** Resolves only once the change is stored. `work` may run twice, so it must be repeatable. */
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, done: (value: T) => void) => void): Promise<T | undefined> {
  const attempt = async () => {
    const db = await connect();
    return new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let value: T | undefined;
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error ?? new Error('The storage on this device stopped.'));
      work(tx.objectStore(STORE), (result) => { value = result; });
    });
  };
  try {
    return await attempt();
  } catch {
    const old = connection;
    connection = null;
    old?.then((db) => db.close()).catch(() => {});
    return attempt();
  }
}

const record = (name: string, content: string) => {
  const now = Date.now();
  return { path: pathOf(name), folder: FOLDER, type: 'file', size: content.length, ctime: now, mtime: now, content };
};

export const webFiles: NoteFiles = {
  list: async () => {
    const found = await run<any[]>('readonly', (store, done) => {
      const request = store.index('by_folder').getAll(FOLDER);
      request.onsuccess = () => done(request.result);
    });
    return (found ?? [])
      .filter((entry) => entry.type === 'file')
      .map((entry) => ({ name: entry.path.slice(FOLDER.length + 1), mtime: entry.mtime }));
  },
  read: async (name) => {
    const entry = await run<any>('readonly', (store, done) => {
      const request = store.get(pathOf(name));
      request.onsuccess = () => done(request.result);
    });
    if (!entry) throw new Error('File does not exist.');
    return entry.content || '';
  },
  write: async (name, text) => {
    await run('readwrite', (store) => { store.put(record(name, text)); });
  },
  rename: async (from, to) => {
    const moved = await run<boolean>('readwrite', (store, done) => {
      const request = store.get(pathOf(from));
      request.onsuccess = () => {
        if (request.result) {
          store.put({ ...request.result, path: pathOf(to) });
          store.delete(pathOf(from));
          done(true);
          return;
        }
        // Already moved, if the connection dropped just after the change.
        const target = store.getKey(pathOf(to));
        target.onsuccess = () => done(target.result !== undefined);
      };
    });
    if (!moved) throw new Error('File does not exist.');
  },
  remove: async (name) => {
    await run('readwrite', (store) => { store.delete(pathOf(name)); });
  },
};
