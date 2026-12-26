import type { Numerals, ResolvedDirection } from '../types';
import { renderMarkdown } from './markdown';
import { buildPreviewCss, buildPreviewFontCss } from './previewThemes';

export function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface DocumentHtmlOptions {
  title: string;
  markdown: string;
  /** Finished HTML to show instead of `markdown`. */
  content?: string;
  previewTheme: string;
  customCSS?: string | null;
  palette: Record<string, string>;
  mode: 'dark' | 'light';
  direction: ResolvedDirection;
  numerals: Numerals;
  /** file name -> base64 for export/PDF; null uses relative ./fonts URLs */
  fontEmbed?: Record<string, string> | null;
  forExport?: boolean;
  includePageInner?: boolean;
}

export function buildDocumentHtml(options: DocumentHtmlOptions): string {
  const css = buildPreviewCss(options.previewTheme, options.palette, {
    forExport: Boolean(options.forExport),
    customCSS: options.customCSS || null,
    mode: options.mode,
  });
  const fontCss = buildPreviewFontCss(options.previewTheme, options.fontEmbed || null);
  const content = options.content ?? renderMarkdown(options.markdown);
  const numeralsClass =
    options.numerals === 'arabic-indic'
      ? 'numerals-arabic-indic'
      : options.numerals === 'persian'
        ? 'numerals-persian'
        : '';
  const lang = options.direction === 'rtl' ? 'ur' : 'en';
  return `<!doctype html>
<html lang="${lang}" dir="${options.direction}" data-export="${options.forExport ? 'true' : 'false'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Nexanasikh">
<title>${escapeHtml(options.title || 'Untitled')}</title>
<style>
${fontCss}
${css}
</style>
</head>
<body class="${numeralsClass}">
<main class="page">
${content}
</main>
</body>
</html>`;
}

export function buildPreviewHtml(
  options: Omit<DocumentHtmlOptions, 'forExport' | 'fontEmbed'>,
): string {
  return buildDocumentHtml({ ...options, forExport: false, fontEmbed: null });
}
