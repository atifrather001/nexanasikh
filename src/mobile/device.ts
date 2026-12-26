import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Keyboard } from '@capacitor/keyboard';
import { Preferences } from '@capacitor/preferences';
import type { Settings } from '../types';
import type { LanguageFiles } from '../lib/urduEngine';
import { NoteLibrary } from './library';

declare const __LANGUAGE_FILES__: string[];

const directory = Directory.Documents;
const encoding = Encoding.UTF8;

export const library = new NoteLibrary({
  list: async () => {
    const { files } = await Filesystem.readdir({ path: '', directory });
    return files.filter((f) => f.type === 'file').map(({ name, mtime }) => ({ name, mtime: mtime || Date.now() }));
  },
  read: async (path) => (await Filesystem.readFile({ path, directory, encoding })).data as string,
  write: async (path, data) => void (await Filesystem.writeFile({ path, data, directory, encoding })),
  rename: (from, to) => Filesystem.rename({ from, to, directory, toDirectory: directory }),
  remove: (path) => Filesystem.deleteFile({ path, directory }),
});

const PHONE_DEFAULTS: Partial<Settings> = { appearance: 'system', responsiveTextSizing: false };

export const settingsStore = {
  get: async (): Promise<Partial<Settings>> => {
    const { value } = await Preferences.get({ key: 'settings' });
    try {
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
      return [name.replace(/\.gz$/, ''), text];
    }),
  );
  return Object.fromEntries(files);
}

export function prepareKeyboard(): void {
  if (Capacitor.getPlatform() === 'ios') void Keyboard.setAccessoryBarVisible({ isVisible: false });
}
