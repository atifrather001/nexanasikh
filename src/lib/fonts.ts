export interface FontSpec {
  family: string;
  label: string;
  category: 'arabic' | 'latin' | 'mono' | 'syriac' | 'system';
  files: { weight: number; file: string }[];
  fallback: string;
  notes?: string;
}

export const CUSTOM_FONT_FAMILY = 'Nexanasikh Custom';

/**
 * Fonts bundled with Nexanasikh. All are SIL Open Font License 1.1 fonts, the
 * same open font families that Katib ships (see public/licenses/OFL-1.1.txt
 * and the notices in About → Licenses).
 */
export const FONTS: FontSpec[] = [
  {
    family: 'System Default',
    label: 'System Default',
    category: 'system',
    files: [],
    fallback: '-apple-system, "Segoe UI", system-ui, sans-serif',
  },
  {
    family: 'Noto Naskh Arabic',
    label: 'Noto Naskh Arabic',
    category: 'arabic',
    files: [
      { weight: 400, file: 'NotoNaskhArabic-Regular.ttf' },
      { weight: 700, file: 'NotoNaskhArabic-Bold.ttf' },
    ],
    fallback: 'serif',
    notes: 'Balanced naskh for Arabic, Urdu and Persian prose',
  },
  {
    family: 'Amiri',
    label: 'Amiri',
    category: 'arabic',
    files: [
      { weight: 400, file: 'amiri-regular.ttf' },
      { weight: 700, file: 'amiri-bold.ttf' },
    ],
    fallback: 'serif',
    notes: 'Classical bookish naskh',
  },
  {
    family: 'Amiri Typewriter',
    label: 'Amiri Typewriter',
    category: 'arabic',
    files: [
      { weight: 400, file: 'amiritypewriter-regular.ttf' },
      { weight: 700, file: 'amiritypewriter-bold.ttf' },
    ],
    fallback: 'serif',
    notes: 'Typewriter proportions for Arabic script',
  },
  {
    family: 'Noto Kufi Arabic',
    label: 'Noto Kufi Arabic',
    category: 'arabic',
    files: [
      { weight: 400, file: 'NotoKufiArabic-Regular.ttf' },
      { weight: 700, file: 'NotoKufiArabic-Bold.ttf' },
    ],
    fallback: 'sans-serif',
    notes: 'Geometric kufi for headings',
  },
  {
    family: 'Noto Nastaliq Urdu',
    label: 'Noto Nastaliq Urdu',
    category: 'arabic',
    files: [{ weight: 400, file: 'NotoNastaliqUrdu-Regular.ttf' }],
    fallback: 'serif',
    notes: 'Calligraphic nastaliq for Urdu',
  },
  {
    family: 'Scheherazade',
    label: 'Scheherazade',
    category: 'arabic',
    files: [
      { weight: 400, file: 'Scheherazade-Regular.ttf' },
      { weight: 700, file: 'Scheherazade-Bold.ttf' },
    ],
    fallback: 'serif',
  },
  {
    family: 'Thabit',
    label: 'Thabit',
    category: 'arabic',
    files: [
      { weight: 400, file: 'Thabit.ttf' },
      { weight: 700, file: 'Thabit-Bold.ttf' },
    ],
    fallback: 'serif',
  },
  {
    family: 'Kawkab Mono',
    label: 'Kawkab Mono',
    category: 'mono',
    files: [
      { weight: 400, file: 'KawkabMono-Regular.ttf' },
      { weight: 700, file: 'KawkabMono-Bold.ttf' },
    ],
    fallback: 'monospace',
    notes: 'Monospaced Arabic/Latin code font',
  },
  {
    family: 'Noto Serif',
    label: 'Noto Serif',
    category: 'latin',
    files: [
      { weight: 400, file: 'NotoSerif-Regular.ttf' },
      { weight: 700, file: 'NotoSerif-Bold.ttf' },
    ],
    fallback: 'serif',
    notes: 'Latin serif companion',
  },
  {
    family: 'Noto Sans Syriac Eastern',
    label: 'Noto Sans Syriac Eastern',
    category: 'syriac',
    files: [{ weight: 400, file: 'NotoSansSyriacEastern-Regular.ttf' }],
    fallback: 'sans-serif',
  },
  {
    family: 'Noto Sans Syriac Estrangela',
    label: 'Noto Sans Syriac Estrangela',
    category: 'syriac',
    files: [{ weight: 400, file: 'NotoSansSyriacEstrangela-Regular.ttf' }],
    fallback: 'sans-serif',
  },
  {
    family: 'Noto Sans Syriac Western',
    label: 'Noto Sans Syriac Western',
    category: 'syriac',
    files: [{ weight: 400, file: 'NotoSansSyriacWestern-Regular.ttf' }],
    fallback: 'sans-serif',
  },
  {
    family: 'Courier New',
    label: 'Courier New',
    category: 'mono',
    files: [],
    fallback: 'Courier New, monospace',
  },
];

export function getFontSpec(family: string): FontSpec | undefined {
  return FONTS.find((font) => font.family === family);
}

export function getFontFile(family: string, weight: number): string | undefined {
  const spec = getFontSpec(family);
  if (!spec) return undefined;
  return (spec.files.find((f) => f.weight === weight) || spec.files[0])?.file;
}

export function fontStack(family: string, fallbackFamily: string): string {
  if (family === CUSTOM_FONT_FAMILY) {
    return `"${CUSTOM_FONT_FAMILY}", "${fallbackFamily}", "Noto Serif", serif`;
  }
  const spec = getFontSpec(family);
  if (!spec) return `"${family}", "${fallbackFamily}", serif`;
  if (spec.category === 'system') {
    return spec.fallback;
  }
  const primary = `"${spec.family}"`;
  const fallback = fallbackFamily ? `, "${fallbackFamily}"` : '';
  const generic = spec.family === 'Kawkab Mono' || spec.family === 'Courier New' ? ', monospace' : ', serif';
  return `${primary}${fallback}${generic}`;
}

/** Inject @font-face rules for all bundled fonts once at startup. */
export function installBundledFonts(): void {
  if (document.getElementById('nexa-font-faces')) return;
  const style = document.createElement('style');
  style.id = 'nexa-font-faces';
  const rules: string[] = [];
  for (const font of FONTS) {
    for (const f of font.files) {
      if (f.file.startsWith('fonts/')) continue;
      rules.push(
        `@font-face { font-family: "${font.family}"; src: url("./fonts/${f.file}") format(truetype); font-weight: ${f.weight}; font-style: normal; font-display: swap; }`,
      );
    }
  }
  style.textContent = rules.join('\n');
  document.head.appendChild(style);
}

export interface Base64Font {
  family: string;
  weight: number;
  file: string;
  base64: string;
}

/**
 * Register a user-supplied font under the unified family name used by the
 * Typography settings.
 */
export async function registerCustomFont(base64: string): Promise<void> {
  const binary = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const face = new FontFace(CUSTOM_FONT_FAMILY, binary.buffer as ArrayBuffer);
  await face.load();
  document.fonts.add(face);
}
