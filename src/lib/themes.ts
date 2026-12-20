export type ColorMode = 'dark' | 'light';

export interface ThemeDef {
  id: string;
  name: string;
  accent: string;
  hue: number;
  sat: number;
  mood: string;
}

/**
 * Curated palette of modern, trend-aware colour themes. The first four are
 * the ones explicitly requested (olive green, sea green, sea blue, mustard);
 * the rest are popular contemporary tones.
 */
export const THEMES: ThemeDef[] = [
  { id: 'olive', name: 'Olive Green', accent: '#93A65E', hue: 82, sat: 18, mood: 'Earthy & calm' },
  { id: 'sea-green', name: 'Sea Green', accent: '#45B19B', hue: 168, sat: 22, mood: 'Fresh & coastal' },
  { id: 'sea-blue', name: 'Sea Blue', accent: '#5196C7', hue: 204, sat: 24, mood: 'Deep & focused' },
  { id: 'mustard', name: 'Mustard', accent: '#D6AE3F', hue: 45, sat: 30, mood: 'Bold & warm' },
  { id: 'sage', name: 'Sage', accent: '#A3B89E', hue: 115, sat: 13, mood: 'Quiet & organic' },
  { id: 'terracotta', name: 'Terracotta', accent: '#CF876B', hue: 18, sat: 24, mood: 'Sun-baked & warm' },
  { id: 'dusty-rose', name: 'Dusty Rose', accent: '#CC8893', hue: 350, sat: 24, mood: 'Soft & romantic' },
  { id: 'lavender', name: 'Lavender', accent: '#AB9AD4', hue: 262, sat: 24, mood: 'Dreamy & serene' },
  { id: 'peach', name: 'Peach Fuzz', accent: '#EDB79A', hue: 24, sat: 26, mood: 'Gentle & optimistic' },
  { id: 'mocha', name: 'Mocha Mousse', accent: '#A67E64', hue: 25, sat: 20, mood: 'Rich & cosy' },
  { id: 'matcha', name: 'Matcha', accent: '#99B37A', hue: 92, sat: 18, mood: 'Bright & herbal' },
  { id: 'midnight', name: 'Midnight', accent: '#7493BD', hue: 216, sat: 20, mood: 'Calm & nocturnal' },
  { id: 'cherry', name: 'Cherry', accent: '#D5626D', hue: 355, sat: 26, mood: 'Vivid & confident' },
  { id: 'plum', name: 'Plum', accent: '#A06FA6', hue: 295, sat: 20, mood: 'Mysterious & elegant' },
  { id: 'ocean', name: 'Ocean', accent: '#4FA1B0', hue: 188, sat: 24, mood: 'Cool & flowing' },
  { id: 'sand', name: 'Sand', accent: '#CCB384', hue: 38, sat: 28, mood: 'Natural & neutral' },
  { id: 'mint', name: 'Mint', accent: '#7EC7AA', hue: 155, sat: 22, mood: 'Clean & refreshing' },
  { id: 'charcoal', name: 'Charcoal', accent: '#9CA5AF', hue: 215, sat: 9, mood: 'Minimal & precise' },
];

export const DEFAULT_THEME_ID = 'olive';

export function getTheme(id: string): ThemeDef {
  return THEMES.find((theme) => theme.id === id) || THEMES[0];
}

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hexToHsl(hex: string): Hsl {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sat = s / 100;
  const light = l / 100;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return light - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}

function hsl(h: number, s: number, l: number): string {
  const normH = ((h % 360) + 360) % 360;
  return `hsl(${normH.toFixed(1)} ${clamp(s, 0, 100).toFixed(1)}% ${clamp(l, 0, 100).toFixed(1)}%)`;
}

function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(((h % 360) + 360) % 360, s, l);
  return `#${[r, g, b]
    .map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0'))
    .join('')}`;
}

function rgba(h: number, s: number, l: number, alphaValue: number): string {
  const [r, g, b] = hslToRgb(h, s, l);
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alphaValue})`;
}

function luminance(hex: string): number {
  const { h, s, l } = hexToHsl(hex);
  const [r, g, b] = hslToRgb(h, s, l);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function buildPalette(themeId: string, mode: ColorMode): Record<string, string> {
  const theme = getTheme(themeId);
  const { hue, sat } = theme;
  const acc = hexToHsl(theme.accent);
  const isDark = mode === 'dark';

  if (isDark) {
    const accent = theme.accent;
    const accentStrong = hsl(acc.h, clamp(acc.s + 4, 0, 95), Math.min(82, acc.l + 10));
    return {
      '--bg': hsl(hue, sat * 0.9, 8.5),
      '--bg-elev': hsl(hue, sat, 11.5),
      '--bg-elev-2': hsl(hue, sat, 14.5),
      '--bg-hover': hsl(hue, sat, 19),
      '--titlebar-bg': hsl(hue, sat, 10),
      '--sidebar-bg': hsl(hue, sat, 10.5),
      '--editor-bg': hsl(hue, sat * 0.8, 9),
      '--border': hsl(hue, sat, 23.5),
      '--border-strong': hsl(hue, sat, 34),
      '--text': hsl(hue, Math.max(6, sat * 0.5), 93),
      '--text-muted': hsl(hue, Math.max(5, sat * 0.45), 66),
      '--text-faint': hsl(hue, Math.max(4, sat * 0.4), 48),
      '--accent': accent,
      '--accent-strong': accentStrong,
      '--accent-contrast': luminance(accent) > 0.55 ? '#10140f' : '#ffffff',
      '--accent-soft': rgba(acc.h, acc.s, acc.l, 0.16),
      '--accent-soft-2': rgba(acc.h, acc.s, acc.l, 0.28),
      '--selection': rgba(acc.h, acc.s, acc.l, 0.32),
      '--scrollbar': hsl(hue, sat, 28),
      '--shadow': '0 24px 60px rgba(0, 0, 0, 0.45)',
      '--shadow-soft': '0 8px 24px rgba(0, 0, 0, 0.25)',
      '--danger': hsl(354, 72, 64),
      '--warning': hsl(40, 90, 64),
      '--success': hsl(150, 52, 58),
      '--syntax-heading': hsl(acc.h, clamp(acc.s, 40, 85), 74),
      '--syntax-strong': hsl(acc.h, clamp(acc.s + 8, 45, 90), 78),
      '--syntax-emph': hsl((acc.h + 40) % 360, 62, 76),
      '--syntax-link': hsl((acc.h + 15) % 360, 72, 74),
      '--syntax-code': hsl(hue, 22, 82),
      '--syntax-quote': hsl(hue, 30, 68),
      '--syntax-list': hsl((acc.h + 25) % 360, 60, 72),
      '--syntax-diacritic': hsl(42, 88, 64),
      '--syntax-mark': rgba(acc.h, acc.s, acc.l, 0.22),
      '--editor-caret': accent,
      '--overlay': 'rgba(0, 0, 0, 0.55)',
      '--panel-preview-bg': hsl(hue, sat, 10.5),
      '--code-bg': hsl(hue, sat, 14),
    };
  }

  const accentH = acc.h;
  const accentS = clamp(acc.s, 35, 78);
  const accentL = Math.min(acc.l, 42);
  const accentHex = hslToHex(accentH, accentS, accentL);
  return {
    '--bg': hsl(hue, sat * 1.5, 97.2),
    '--bg-elev': hsl(hue, sat * 1.5, 99),
    '--bg-elev-2': hsl(hue, sat * 1.6, 94.8),
    '--bg-hover': hsl(hue, sat * 1.6, 92),
    '--titlebar-bg': hsl(hue, sat * 1.5, 96),
    '--sidebar-bg': hsl(hue, sat * 1.5, 95.5),
    '--editor-bg': hsl(hue, sat * 1.4, 98.6),
    '--border': hsl(hue, sat * 1.2, 86),
    '--border-strong': hsl(hue, sat * 1.2, 74),
    '--text': hsl(hue, 22, 13),
    '--text-muted': hsl(hue, 12, 37),
    '--text-faint': hsl(hue, 10, 50),
    '--accent': accentHex,
    '--accent-strong': hsl(accentH, accentS, Math.min(accentL, 32)),
    '--accent-contrast': luminance(accentHex) > 0.6 ? '#0f140f' : '#ffffff',
    '--accent-soft': rgba(accentH, accentS, accentL, 0.12),
    '--accent-soft-2': rgba(accentH, accentS, accentL, 0.22),
    '--selection': rgba(accentH, accentS, accentL, 0.22),
    '--scrollbar': hsl(hue, sat * 1.2, 76),
    '--shadow': '0 24px 60px rgba(40, 34, 20, 0.18)',
    '--shadow-soft': '0 8px 24px rgba(40, 34, 20, 0.1)',
    '--danger': hsl(354, 65, 45),
    '--warning': hsl(35, 80, 38),
    '--success': hsl(150, 55, 34),
    '--syntax-heading': hsl(accentH, clamp(accentS, 35, 70), 32),
    '--syntax-strong': hsl(accentH, clamp(accentS + 5, 40, 75), 36),
    '--syntax-emph': hsl((accentH + 40) % 360, 55, 42),
    '--syntax-link': hsl((accentH + 15) % 360, 65, 38),
    '--syntax-code': hsl(hue, 15, 28),
    '--syntax-quote': hsl(hue, 20, 40),
    '--syntax-list': hsl((accentH + 25) % 360, 55, 38),
    '--syntax-diacritic': hsl(36, 85, 36),
    '--syntax-mark': rgba(accentH, accentS, accentL, 0.16),
    '--editor-caret': accentHex,
    '--overlay': 'rgba(30, 26, 16, 0.35)',
    '--panel-preview-bg': hsl(hue, sat * 1.4, 98.2),
    '--code-bg': hsl(hue, sat * 1.4, 94),
  };
}

/** Fixed light "paper" palette used for exports and printing. */
export const PAPER_PALETTE: Record<string, string> = {
  '--bg': '#ffffff',
  '--bg-elev': '#f6f1e7',
  '--bg-elev-2': '#efe9dc',
  '--bg-hover': '#ece5d7',
  '--border': '#e2dacb',
  '--border-strong': '#cdc2ad',
  '--text': '#1e1c17',
  '--text-muted': '#5d574b',
  '--text-faint': '#8d8678',
  '--accent': '#8c6a2f',
  '--accent-strong': '#6f5120',
  '--accent-contrast': '#ffffff',
  '--accent-soft': 'rgba(140, 106, 47, 0.12)',
  '--accent-soft-2': 'rgba(140, 106, 47, 0.22)',
  '--selection': 'rgba(140, 106, 47, 0.2)',
  '--syntax-heading': '#4a3a1c',
  '--syntax-strong': '#4a3a1c',
  '--syntax-emph': '#6d4b26',
  '--syntax-link': '#1c5c86',
  '--syntax-code': '#3f3a32',
  '--syntax-quote': '#5d574b',
  '--syntax-list': '#8c6a2f',
  '--syntax-diacritic': '#b07d1f',
  '--syntax-mark': '#f4e6c8',
  '--code-bg': '#f4efe3',
};

export function resolveColorMode(appearance: string): ColorMode {
  if (appearance === 'light' || appearance === 'dark') return appearance;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

export function applyTheme(themeId: string, mode: ColorMode): void {
  const root = document.documentElement;
  const palette = buildPalette(themeId, mode);
  for (const [key, value] of Object.entries(palette)) {
    root.style.setProperty(key, value);
  }
  root.dataset.theme = getTheme(themeId).id;
  root.dataset.mode = mode;
  root.style.colorScheme = mode;
}
