import { FONTS } from './fonts';

export interface PreviewThemeDef {
  id: string;
  name: string;
  description: string;
  bodyFamily: string;
  headingFamily: string;
  bodySize: string;
  lineHeight: number;
  headingLineHeight: number;
  wordSpacing: string;
  files: string[];
}

/**
 * Preview / export typography themes. The four classical themes mirror the
 * names Katib offers (Bulaq, Furja, Layla, Tabriz); Classic is our neutral
 * Latin/Arabic default and Custom appends the user's CSS.
 */
export const PREVIEW_THEMES: PreviewThemeDef[] = [
  {
    id: 'Bulaq',
    name: 'Bulaq',
    description: 'Amiri book setting for long-form Arabic',
    bodyFamily: "'Amiri', 'Noto Naskh Arabic', serif",
    headingFamily: "'Amiri', 'Noto Naskh Arabic', serif",
    bodySize: '1.06em',
    lineHeight: 2,
    headingLineHeight: 1.5,
    wordSpacing: 'normal',
    files: [
      'amiri-regular.ttf',
      'amiri-bold.ttf',
      'NotoSerif-Regular.ttf',
      'NotoSerif-Bold.ttf',
    ],
  },
  {
    id: 'Furja',
    name: 'Furja',
    description: 'Noto Naskh body with Kufi headings',
    bodyFamily: "'Noto Naskh Arabic', 'Noto Serif', serif",
    headingFamily: "'Noto Kufi Arabic', 'Noto Naskh Arabic', sans-serif",
    bodySize: '1em',
    lineHeight: 2,
    headingLineHeight: 1.5,
    wordSpacing: 'normal',
    files: [
      'NotoNaskhArabic-Regular.ttf',
      'NotoNaskhArabic-Bold.ttf',
      'NotoKufiArabic-Regular.ttf',
      'NotoKufiArabic-Bold.ttf',
      'NotoSerif-Regular.ttf',
      'NotoSerif-Bold.ttf',
    ],
  },
  {
    id: 'Layla',
    name: 'Layla',
    description: 'Scheherazade with generous line spacing',
    bodyFamily: "'Scheherazade', 'Noto Naskh Arabic', serif",
    headingFamily: "'Scheherazade', 'Noto Naskh Arabic', serif",
    bodySize: '1.35em',
    lineHeight: 1.65,
    headingLineHeight: 1.4,
    wordSpacing: 'normal',
    files: [
      'Scheherazade-Regular.ttf',
      'Scheherazade-Bold.ttf',
      'NotoSerif-Regular.ttf',
      'NotoSerif-Bold.ttf',
    ],
  },
  {
    id: 'Tabriz',
    name: 'Tabriz',
    description: 'Nastaliq — the classic Urdu book face',
    bodyFamily: "'Noto Nastaliq Urdu', 'Noto Naskh Arabic', serif",
    headingFamily: "'Noto Nastaliq Urdu', 'Noto Naskh Arabic', serif",
    bodySize: '1.05em',
    lineHeight: 2.5,
    headingLineHeight: 1.6,
    wordSpacing: '0.12em',
    files: [
      'NotoNastaliqUrdu-Regular.ttf',
      'NotoSerif-Regular.ttf',
      'NotoSerif-Bold.ttf',
    ],
  },
  {
    id: 'Classic',
    name: 'Classic',
    description: 'Neutral Noto Serif setting for Latin and Arabic',
    bodyFamily: "'Noto Serif', 'Noto Naskh Arabic', serif",
    headingFamily: "'Noto Serif', 'Noto Naskh Arabic', serif",
    bodySize: '1em',
    lineHeight: 1.8,
    headingLineHeight: 1.35,
    wordSpacing: 'normal',
    files: [
      'NotoSerif-Regular.ttf',
      'NotoSerif-Bold.ttf',
      'NotoNaskhArabic-Regular.ttf',
      'NotoNaskhArabic-Bold.ttf',
    ],
  },
  {
    id: 'Custom',
    name: 'Custom CSS',
    description: 'Classic base with your own stylesheet appended',
    bodyFamily: "'Noto Serif', 'Noto Naskh Arabic', serif",
    headingFamily: "'Noto Serif', 'Noto Naskh Arabic', serif",
    bodySize: '1em',
    lineHeight: 1.8,
    headingLineHeight: 1.35,
    wordSpacing: 'normal',
    files: [
      'NotoSerif-Regular.ttf',
      'NotoSerif-Bold.ttf',
      'NotoNaskhArabic-Regular.ttf',
      'NotoNaskhArabic-Bold.ttf',
    ],
  },
];

export function getPreviewThemeDef(id: string): PreviewThemeDef {
  return PREVIEW_THEMES.find((theme) => theme.id === id) || PREVIEW_THEMES[0];
}

export interface FontFileEntry {
  family: string;
  weight: number;
  file: string;
}

export function getPreviewFontFiles(themeId: string): string[] {
  return Array.from(new Set(getPreviewThemeDef(themeId).files));
}

export function getPreviewFontEntries(themeId: string): FontFileEntry[] {
  const files = new Set(getPreviewFontFiles(themeId));
  const entries: FontFileEntry[] = [];
  for (const font of FONTS) {
    for (const f of font.files) {
      if (!files.has(f.file)) continue;
      entries.push({ family: font.family, weight: f.weight, file: f.file });
    }
  }
  return entries;
}

/**
 * Build @font-face CSS for a preview theme.
 * When `embed` maps file names to base64, data URLs are used (exports/PDF);
 * otherwise relative ./fonts URLs are used (live preview).
 */
export function buildPreviewFontCss(
  themeId: string,
  embed: Record<string, string> | null,
): string {
  const entries = getPreviewFontEntries(themeId);
  const rules = entries.map((entry) => {
    let source: string;
    if (embed && embed[entry.file]) {
      source = `data:font/ttf;base64,${embed[entry.file]}`;
    } else if (typeof document !== 'undefined') {
      source = new URL(`./fonts/${entry.file}`, document.baseURI).href;
    } else {
      source = `./fonts/${entry.file}`;
    }
    return `@font-face { font-family: "${entry.family}"; src: url("${source}") format("truetype"); font-weight: ${entry.weight}; font-style: normal; font-display: swap; }`;
  });
  return rules.join('\n');
}

function googleHexToCss(name: string): string {
  return `var(${name})`;
}

/**
 * Generate the preview/export stylesheet for a theme and palette.
 * `colors` is a map of CSS custom properties produced by themes.ts
 * (or PAPER_PALETTE for exports).
 */
export function buildPreviewCss(
  previewThemeId: string,
  colors: Record<string, string>,
  options: {
    forExport?: boolean;
    customCSS?: string | null;
    mode?: 'dark' | 'light';
    customFontCss?: string | null;
  } = {},
): string {
  const theme = getPreviewThemeDef(previewThemeId);
  const c = (name: string, fallback = '#000') => colors[name] || fallback;
  const bg = c('--bg', '#ffffff');
  const text = c('--text', '#1c1b18');
  const muted = c('--text-muted', '#5d574b');
  const faint = c('--text-faint', '#8d8678');
  const border = c('--border', '#e2dacb');
  const borderStrong = c('--border-strong', '#cdc2ad');
  const accent = c('--accent', '#8c6a2f');
  const link = c('--syntax-link', '#1c5c86');
  const code = c('--syntax-code', '#3f3a32');
  const quote = c('--syntax-quote', '#5d574b');
  const codeBg = c('--code-bg', '#f4efe3');
  const bgElev = c('--bg-elev', '#f6f1e7');
  const heading = c('--syntax-heading', text);
  const forExport = Boolean(options.forExport);
  void googleHexToCss;

  const base = `
:root { color-scheme: ${options.mode || 'light'}; }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; background: ${bg}; }
body {
  margin: 0;
  background: ${bg};
  color: ${text};
  font-family: ${theme.bodyFamily};
  font-size: ${forExport ? '12pt' : theme.bodySize};
  line-height: ${theme.lineHeight};
  word-spacing: ${theme.wordSpacing};
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  overflow-wrap: break-word;
}
.page {
  max-width: ${forExport ? 'none' : '48rem'};
  margin: 0 auto;
  padding: ${forExport ? '0' : '38px 36px 80px'};
}
h1, h2, h3, h4, h5, h6 {
  font-family: ${theme.headingFamily};
  color: ${heading};
  line-height: ${theme.headingLineHeight};
  font-weight: 700;
  margin: 1.35em 0 0.55em;
  break-after: avoid;
}
h1:first-child, h2:first-child, h3:first-child, h4:first-child, h5:first-child, h6:first-child { margin-top: 0; }
h1 { font-size: 2.25em; }
h2 { font-size: 1.7em; }
h3 { font-size: 1.32em; }
h4 { font-size: 1.12em; }
h5 { font-size: 1em; }
h6 { font-size: 0.9em; letter-spacing: 0.04em; text-transform: uppercase; color: ${muted}; }
p { margin: 0 0 1em; }
a { color: ${link}; text-decoration: underline; text-underline-offset: 3px; }
strong { font-weight: 700; }
em { font-style: italic; }
del { color: ${faint}; }
mark { background: ${c('--accent-soft-2', 'rgba(140,106,47,.22)')}; color: inherit; padding: 0 .15em; border-radius: 3px; }
mark.hl-yellow { background: rgba(255,204,0,.45); }
mark.hl-green { background: rgba(52,199,89,.36); }
mark.hl-blue { background: rgba(10,132,255,.3); }
mark.hl-pink { background: rgba(255,45,125,.28); }
blockquote {
  margin: 1.5em 0;
  padding-inline-start: 1.1em;
  border-inline-start: 3px solid ${accent};
  color: ${quote};
}
blockquote > p:last-child { margin-bottom: 0; }
ul, ol { margin: 0 0 1.1em; padding-inline-start: 1.7em; }
li { margin: 0.3em 0; }
li > p { margin-bottom: 0.4em; }
.numerals-arabic-indic ol { list-style-type: arabic-indic; }
.numerals-persian ol { list-style-type: persian; }
.task-list-item { list-style: none; }
.task-list-item-checkbox { margin-inline-end: 0.2em; color: ${accent}; font-family: "Apple Symbols", "Segoe UI Symbol", sans-serif; }
u { text-underline-offset: 0.25em; }
hr { border: 0; border-top: 1px solid ${border}; margin: 2em 0; }
code {
  font-family: "Kawkab Mono", "Courier New", ui-monospace, SFMono-Regular, monospace;
  font-size: 0.86em;
  background: ${codeBg};
  color: ${code};
  padding: 0.12em 0.35em;
  border-radius: 4px;
  direction: ltr;
}
pre {
  background: ${codeBg};
  border: 1px solid ${border};
  border-radius: 10px;
  padding: 1em 1.2em;
  overflow-x: auto;
  direction: ltr;
  text-align: left;
  margin: 0 0 1.3em;
  line-height: 1.55;
}
pre code { background: transparent; padding: 0; font-size: 0.9em; white-space: pre; }
table { border-collapse: collapse; width: 100%; margin: 1.2em 0; font-size: 0.95em; }
th, td { border: 1px solid ${border}; padding: 0.5em 0.7em; text-align: start; vertical-align: top; }
th { background: ${bgElev}; font-weight: 700; }
img { max-width: 100%; height: auto; border-radius: 6px; }
figure { margin: 1.4em 0; }
figcaption { color: ${muted}; font-size: 0.9em; }
.footnotes { font-size: 0.88em; color: ${muted}; margin-top: 2.4em; border-top: 1px solid ${border}; padding-top: 1em; }
.footnotes ol { padding-inline-start: 1.4em; }
.footnote-ref { text-decoration: none; }
.footnote-backref { text-decoration: none; }
kbd {
  font-family: "Kawkab Mono", ui-monospace, monospace;
  font-size: 0.85em;
  border: 1px solid ${borderStrong};
  border-bottom-width: 2px;
  border-radius: 5px;
  padding: 0.1em 0.4em;
  background: ${bgElev};
}
dl { margin: 0 0 1.2em; }
dt { font-weight: 700; margin-top: 0.7em; }
dd { margin-inline-start: 1.5em; color: ${muted}; }
::selection { background: ${c('--selection', 'rgba(140,106,47,.2)')}; }
${options.customCSS || ''}
${options.customFontCss || ''}
${
  forExport
    ? `@page { size: A4; margin: 18mm 17mm; }
@media print {
  html, body { background: #ffffff !important; color: #1c1b18 !important; }
  .page { padding: 0; max-width: none; }
  a { color: #1c5c86; }
  pre, blockquote, table, figure { break-inside: avoid; }
}`
    : `@media (max-width: 640px) {
  .page { padding: 24px 20px 56px; }
}`
}
`;
  return base;
}
