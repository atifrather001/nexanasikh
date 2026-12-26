import type {
  FormatSidebarWidth,
  Numerals,
  Settings,
  ThemeAppearance,
  TranslitTarget,
  WritingDirectionPreference,
} from '../types';

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  theme: 'olive',
  appearance: 'dark',
  editorFont: 'Noto Naskh Arabic',
  fallbackFont: 'Noto Serif',
  fontSize: 19,
  lineHeight: 1.75,
  ligatures: true,
  kerning: true,
  highlightDiacritics: true,
  liveFormatting: true,
  responsiveTextSizing: true,
  showStats: true,
  showLineCount: true,
  spellcheck: false,
  showPreview: true,
  previewTheme: 'Bulaq',
  previewSyncRate: 180,
  numerals: 'western',
  writingDirection: 'auto',
  showFormatSidebar: true,
  showNotesSidebar: true,
  formatSidebarWidth: 'medium',
  transliteration: {
    enabled: true,
    target: 'urdu',
    autoCommit: true,
    showSuggestions: true,
  },
  learnedTransliterations: { urdu: {}, arabic: {}, hebrew: {} },
  customFont: null,
  customCSS: null,
  sync: {
    enabled: false,
    folder: null,
    autoSync: true,
  },
  lastNoteId: null,
};

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanStringMap(value: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!isObject(value)) return result;
  for (const [key, val] of Object.entries(value)) {
    if (typeof key !== 'string' || typeof val !== 'string') continue;
    if (key.length > 60 || val.length > 200) continue;
    if (!/^[A-Za-z'0-9]+$/.test(key)) continue;
    result[key.toLowerCase()] = val;
  }
  return result;
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, num));
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/**
 * Merge persisted (possibly partial or stale) settings with defaults and
 * coerce values to safe shapes.
 */
export function mergeSettings(raw: unknown): Settings {
  const input = isObject(raw) ? raw : {};
  const transliterationRaw = isObject(input.transliteration) ? input.transliteration : {};
  const learnedRaw = isObject(input.learnedTransliterations)
    ? input.learnedTransliterations
    : {};
  const syncRaw = isObject(input.sync) ? input.sync : {};
  const customFontRaw = isObject(input.customFont) ? input.customFont : null;

  const D = DEFAULT_SETTINGS;
  const settings: Settings = {
    version: 1,
    theme: typeof input.theme === 'string' && input.theme ? input.theme : D.theme,
    appearance: pick<ThemeAppearance>(input.appearance, ['system', 'light', 'dark'], D.appearance),
    editorFont:
      typeof input.editorFont === 'string' && input.editorFont ? input.editorFont : D.editorFont,
    fallbackFont:
      typeof input.fallbackFont === 'string' && input.fallbackFont
        ? input.fallbackFont
        : D.fallbackFont,
    fontSize: clampNumber(input.fontSize, D.fontSize, 11, 48),
    lineHeight: clampNumber(input.lineHeight, D.lineHeight, 1.1, 2.8),
    ligatures: typeof input.ligatures === 'boolean' ? input.ligatures : D.ligatures,
    kerning: typeof input.kerning === 'boolean' ? input.kerning : D.kerning,
    highlightDiacritics:
      typeof input.highlightDiacritics === 'boolean'
        ? input.highlightDiacritics
        : D.highlightDiacritics,
    liveFormatting:
      typeof input.liveFormatting === 'boolean' ? input.liveFormatting : D.liveFormatting,
    responsiveTextSizing:
      typeof input.responsiveTextSizing === 'boolean'
        ? input.responsiveTextSizing
        : D.responsiveTextSizing,
    showStats: typeof input.showStats === 'boolean' ? input.showStats : D.showStats,
    showLineCount:
      typeof input.showLineCount === 'boolean' ? input.showLineCount : D.showLineCount,
    spellcheck: typeof input.spellcheck === 'boolean' ? input.spellcheck : D.spellcheck,
    showPreview: typeof input.showPreview === 'boolean' ? input.showPreview : D.showPreview,
    previewTheme:
      typeof input.previewTheme === 'string' && input.previewTheme
        ? input.previewTheme
        : D.previewTheme,
    previewSyncRate: clampNumber(input.previewSyncRate, D.previewSyncRate, 40, 2000),
    numerals: pick<Numerals>(input.numerals, ['western', 'arabic-indic', 'persian'], D.numerals),
    writingDirection: pick<WritingDirectionPreference>(
      input.writingDirection,
      ['auto', 'ltr', 'rtl'],
      D.writingDirection,
    ),
    showFormatSidebar:
      typeof input.showFormatSidebar === 'boolean'
        ? input.showFormatSidebar
        : D.showFormatSidebar,
    showNotesSidebar:
      typeof input.showNotesSidebar === 'boolean'
        ? input.showNotesSidebar
        : D.showNotesSidebar,
    formatSidebarWidth: pick<FormatSidebarWidth>(
      input.formatSidebarWidth,
      ['narrow', 'medium', 'wide'],
      D.formatSidebarWidth,
    ),
    transliteration: {
      enabled:
        typeof transliterationRaw.enabled === 'boolean'
          ? transliterationRaw.enabled
          : D.transliteration.enabled,
      target: pick<TranslitTarget>(
        transliterationRaw.target,
        ['urdu', 'arabic', 'hebrew'],
        D.transliteration.target,
      ),
      autoCommit:
        typeof transliterationRaw.autoCommit === 'boolean'
          ? transliterationRaw.autoCommit
          : D.transliteration.autoCommit,
      showSuggestions:
        typeof transliterationRaw.showSuggestions === 'boolean'
          ? transliterationRaw.showSuggestions
          : D.transliteration.showSuggestions,
    },
    learnedTransliterations: {
      urdu: cleanStringMap(learnedRaw.urdu),
      arabic: cleanStringMap(learnedRaw.arabic),
      hebrew: cleanStringMap(learnedRaw.hebrew),
    },
    customFont:
      customFontRaw &&
      typeof customFontRaw.fileName === 'string' &&
      /^custom-[\w.-]+\.(ttf|otf|woff2?)$/i.test(customFontRaw.fileName)
        ? {
            fileName: customFontRaw.fileName,
            label:
              typeof customFontRaw.label === 'string' && customFontRaw.label
                ? customFontRaw.label
                : 'Custom Font',
          }
        : null,
    customCSS: typeof input.customCSS === 'string' ? input.customCSS : null,
    sync: {
      enabled: typeof syncRaw.enabled === 'boolean' ? syncRaw.enabled : D.sync.enabled,
      folder: typeof syncRaw.folder === 'string' && syncRaw.folder ? syncRaw.folder : null,
      autoSync: typeof syncRaw.autoSync === 'boolean' ? syncRaw.autoSync : D.sync.autoSync,
    },
    lastNoteId: typeof input.lastNoteId === 'string' ? input.lastNoteId : null,
  };
  return settings;
}

/** Deep-clone settings (safe for structured state updates). */
export function cloneSettings(settings: Settings): Settings {
  return {
    ...settings,
    transliteration: { ...settings.transliteration },
    learnedTransliterations: {
      urdu: { ...settings.learnedTransliterations.urdu },
      arabic: { ...settings.learnedTransliterations.arabic },
      hebrew: { ...settings.learnedTransliterations.hebrew },
    },
    sync: { ...settings.sync },
    customFont: settings.customFont ? { ...settings.customFont } : null,
  };
}
