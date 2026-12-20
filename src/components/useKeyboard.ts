import { useEffect } from 'react';
import type { TranslitTarget } from '../types';

export default function useKeyboard(store: any, api: any) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], .cm-editor')) {
        return;
      }
      const mod = navigator.platform.startsWith('Mac') ? event.metaKey : event.ctrlKey;
      if (!mod) return;
      const { code, altKey: alt, shiftKey: shift } = event;

      const map: Record<string, () => void> = {
        'Mod+N': () => void api.notes.create({ title: 'Untitled', content: '' }),
        'Mod+O': () => void api.dialog.pickFiles({ multi: false }).then((files: string[]) => {
          if (files.length) void api.notes.importFiles(files);
        }),
        'Mod+S': () => {
          // save handled by editor on change
        },
        'Mod+P': () => void api.window.toggleMaximize(),
        'Mod+F': () => {}, // find handled by editor
        'Mod+,': () => void window.nexa.settings.get().then(() => {}),
        'Mod+R': () => void store.setSettings({ showPreview: !store.settings.showPreview }),
        'Mod+T': () => void store.setSettings({ showFormatSidebar: !store.settings.showFormatSidebar }),
        'Mod+Backslash': () => void store.setSettings({ showNotesSidebar: !store.settings.showNotesSidebar }),
        'Mod+Shift+L': () => void store.setSettings({
          appearance: store.settings.appearance === 'dark' ? 'light' : 'dark',
        }),
        'Mod+Alt+T': () => void toggleTransliteration(),
      };

      const key = `${mod ? 'Mod+' : ''}${alt ? 'Alt+' : ''}${shift ? 'Shift+' : ''}${code}`;
      const action = map[key];
      if (action) {
        event.preventDefault();
        action();
      }
    };

    function toggleTransliteration() {
      const t = store.settings.transliteration.target as TranslitTarget;
      const next = t === 'urdu' ? 'arabic' : t === 'arabic' ? 'hebrew' : 'urdu';
      void store.setSettings({ transliteration: { ...store.settings.transliteration, target: next } });
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store, api]);
}
