import { getPreviewFontFiles } from './previewThemes';

/**
 * Read the preview theme's font files through the preload bridge and return
 * a map of fileName -> base64 suitable for embedding in HTML/PDF exports.
 */
export async function collectFontEmbedMap(themeId: string): Promise<Record<string, string>> {
  const files = getPreviewFontFiles(themeId);
  const map: Record<string, string> = {};
  await Promise.all(
    files.map(async (file) => {
      try {
        const result = await window.nexa.fonts.read(file);
        map[file] = result.base64;
      } catch {
        // Missing optional font files keep their relative URL fallback.
      }
    }),
  );
  return map;
}
