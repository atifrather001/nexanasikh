import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Keyboard } from '@capacitor/keyboard';
import { Preferences } from '@capacitor/preferences';
import type { Settings } from '../types';
import type { LanguageFiles } from '../lib/urduEngine';
import { NoteLibrary, type NoteFiles } from './library';
import { webFiles } from './webFiles';

declare const __LANGUAGE_FILES__: string[];

const directory = Directory.Documents;
const encoding = Encoding.UTF8;

/** False in a web browser, where notes live in the browser's own storage. */
export const isNative = Capacitor.isNativePlatform();
/** Inside another page, such as the private preview. */
export const isEmbedded = !isNative && window.self !== window.top;
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Safari can clear a website's notes; a Home Screen app keeps them, in its own storage. */
export const shouldInstall = !isNative && !isEmbedded && isApple && !window.matchMedia('(display-mode: standalone)').matches;

const deviceFiles: NoteFiles = {
  list: async () => {
    const { files } = await Filesystem.readdir({ path: '', directory });
    return files.filter((f) => f.type === 'file').map(({ name, mtime }) => ({ name, mtime: mtime || Date.now() }));
  },
  read: async (path) => (await Filesystem.readFile({ path, directory, encoding })).data as string,
  write: async (path, data) => void (await Filesystem.writeFile({ path, data, directory, encoding })),
  rename: (from, to) => Filesystem.rename({ from, to, directory, toDirectory: directory }),
  remove: (path) => Filesystem.deleteFile({ path, directory }),
};

export const library = new NoteLibrary(isNative ? deviceFiles : webFiles);

const PHONE_DEFAULTS: Partial<Settings> = { appearance: 'system', responsiveTextSizing: false };

export const settingsStore = {
  get: async (): Promise<Partial<Settings>> => {
    try {
      const { value } = await Preferences.get({ key: 'settings' });
      return { ...PHONE_DEFAULTS, ...(value ? JSON.parse(value) : {}) };
    } catch {
      return PHONE_DEFAULTS;
    }
  },
  set: async (settings: Settings): Promise<Settings> => {
    await Preferences.set({ key: 'settings', value: JSON.stringify(settings) });
    return settings;
  },
};

/** The Roman Urdu data bundled in public/language. */
export async function readLanguageFiles(): Promise<LanguageFiles> {
  const files = await Promise.all(
    __LANGUAGE_FILES__.map(async (name) => {
      const response = await fetch(`./language/${name}`);
      if (!response.ok) throw new Error(`${name}: ${response.status}`);
      const data = await response.arrayBuffer();
      const head = new Uint8Array(data, 0, 2);
      // Some servers unzip .gz files on the way.
      const zipped = head[0] === 0x1f && head[1] === 0x8b;
      const text = zipped
        ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
        : new TextDecoder().decode(data);
      return [name.replace(/\.gz$|(?<=\.(?:tsv|json|dic))\.txt$/, ''), text];
    }),
  );
  return Object.fromEntries(files);
}

/** Hand a file to the person: the share sheet on a phone, a download elsewhere. */
export async function saveFile(name: string, text: string, type = 'application/json'): Promise<void> {
  if (isEmbedded) {
    const downloads = await (window as any).claude?.use?.('downloads');
    if (!downloads) throw new Error('Saving a file is not available in this preview.');
    await downloads.save({ filename: name, data: text });
    return;
  }
  const file = new File([text], name, { type });
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

/** The app's own font files as base64, to keep inside a saved page. */
export async function readFonts(files: string[]): Promise<Record<string, string>> {
  const read = async (file: string) => {
    const response = await fetch(`./fonts/${file}`);
    if (!response.ok) throw new Error('The fonts for this page could not be read.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return [file, btoa(text)] as const;
  };
  return Object.fromEntries(await Promise.all(files.map(read)));
}

/** The iPhone app shrinks above the keyboard by itself; a web page has to follow it. */
function followKeyboard(): void {
  const view = window.visualViewport;
  if (!view) return;
  const root = document.documentElement;
  const update = () => {
    root.style.setProperty('--view-height', `${view.height}px`);
    root.style.setProperty('--view-top', `${view.offsetTop}px`);
    root.classList.toggle('keyboard-open', window.innerHeight - view.height > 120);
  };
  view.addEventListener('resize', update);
  view.addEventListener('scroll', update);
  update();
}

/** Small facts about this device that aren't notes or settings. */
export const deviceStore = {
  get<T>(key: string, fallback: T): T {
    try {
      return JSON.parse(localStorage.getItem(`nexanasikh.${key}`) ?? 'null') ?? fallback;
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(`nexanasikh.${key}`, JSON.stringify(value));
    } catch {
      // Without it the backup reminder only shows more often.
    }
  },
};

let updated = false;
/** Calls back once a newer version of the web app is stored and ready to open. */
export function onUpdateReady(callback: () => void): () => void {
  if (updated) callback();
  window.addEventListener('app-updated', callback);
  return () => window.removeEventListener('app-updated', callback);
}

/** Stores the app for offline use, and looks for a newer version when it is opened again. */
function keepUpdated(workers: ServiceWorkerContainer): void {
  // The first version to be stored is the one already on screen.
  let running = workers.controller;
  workers.addEventListener('controllerchange', () => {
    if (running) {
      updated = true;
      window.dispatchEvent(new Event('app-updated'));
    }
    running = workers.controller;
  });
  workers.register('./sw.js', { updateViaCache: 'none' }).then((registration) => {
    document.addEventListener('visibilitychange', () => {
      // Being offline is not a failure.
      if (document.visibilityState === 'visible') registration.update().catch(() => {});
    });
  }).catch((error) => console.error('Offline use is not available', error));
}

export function prepareDevice(): void {
  if (isNative) {
    if (Capacitor.getPlatform() === 'ios') void Keyboard.setAccessoryBarVisible({ isVisible: false });
    return;
  }
  if (isEmbedded) {
    document.documentElement.classList.add('embedded');
    return;
  }
  followKeyboard();
  void navigator.storage?.persist?.().catch(() => {});
  if (import.meta.env.PROD) {
    if (navigator.serviceWorker) keepUpdated(navigator.serviceWorker);
  }
}
