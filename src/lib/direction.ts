import type { ResolvedDirection, WritingDirectionPreference } from '../types';

/**
 * Strong right-to-left script letters. Digits and combining marks are
 * intentionally excluded; they are weak/neutral for direction detection.
 */
const RTL_LETTER_RE = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u;
const LETTER_RE = /\p{L}/u;

export const BIDI_MARKS = {
  lrm: '\u200E',
  rlm: '\u200F',
  alm: '\u061C',
  zwj: '\u200D',
  zwnj: '\u200C',
  lre: '\u202A',
  rle: '\u202B',
  pdf: '\u202C',
  lro: '\u202D',
  rlo: '\u202E',
  lri: '\u2066',
  rli: '\u2067',
  fsi: '\u2068',
  pdi: '\u2069',
} as const;

export type BidiMarkKey = keyof typeof BIDI_MARKS;

export function isStrongRtl(char: string): boolean {
  return RTL_LETTER_RE.test(char);
}

export function isStrongLtr(char: string): boolean {
  return LETTER_RE.test(char) && !RTL_LETTER_RE.test(char);
}

export interface DirectionStats {
  direction: ResolvedDirection;
  rtl: number;
  ltr: number;
  firstStrong: ResolvedDirection | null;
}

/**
 * First strong character wins; used for per-paragraph/per-line base direction.
 */
export function firstStrongDirection(text: string): ResolvedDirection | null {
  for (const char of text) {
    if (isStrongRtl(char)) return 'rtl';
    if (isStrongLtr(char)) return 'ltr';
  }
  return null;
}

/**
 * Dominant writing direction for a whole document, with first-strong tie break.
 * Defaults to ltr when no strong character exists.
 */
export function analyzeDirection(text: string): DirectionStats {
  let rtl = 0;
  let ltr = 0;
  let firstStrong: ResolvedDirection | null = null;
  for (const char of text) {
    if (isStrongRtl(char)) {
      rtl += 1;
      if (!firstStrong) firstStrong = 'rtl';
    } else if (isStrongLtr(char)) {
      ltr += 1;
      if (!firstStrong) firstStrong = 'ltr';
    }
  }
  const direction: ResolvedDirection =
    rtl > ltr ? 'rtl' : ltr > rtl ? 'ltr' : firstStrong || 'ltr';
  return { direction, rtl, ltr, firstStrong };
}

export function detectDirection(text: string): ResolvedDirection {
  return analyzeDirection(text).direction;
}

export function resolveDirection(
  text: string,
  preference: WritingDirectionPreference,
): ResolvedDirection {
  if (preference === 'ltr' || preference === 'rtl') return preference;
  return detectDirection(text);
}

export function lineDirection(line: string, fallback: ResolvedDirection): ResolvedDirection {
  return firstStrongDirection(line) || fallback;
}

/** Wrap a range in directional isolates/marks for the Insert menu. */
export function insertBidiMark(text: string, mark: BidiMarkKey): string {
  return `${text}${BIDI_MARKS[mark]}`;
}
