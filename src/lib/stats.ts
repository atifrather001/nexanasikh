import { withoutHighlightTags } from './highlight';

export interface TextStatistics {
  words: number;
  characters: number;
  letters: number;
  sentences: number;
  lines: number;
}

const SENTENCE_END_RE = /[.!?؟۔…]+/u;
const HAS_CONTENT_RE = /[\p{L}\p{N}]/u;

export function countWords(text: string): number {
  const matches = text.match(/[^\s]+/gu);
  return matches ? matches.length : 0;
}

export function countCharacters(text: string): number {
  return Array.from(text).length;
}

export function countLetters(text: string): number {
  const matches = text.match(/\p{L}/gu);
  return matches ? matches.length : 0;
}

/**
 * Sentence count using common Latin and Arabic-script terminators.
 * Empty input is zero sentences; text without terminators is one sentence.
 */
export function countSentences(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const segments = trimmed
    .split(SENTENCE_END_RE)
    .map((part) => part.trim())
    .filter((part) => HAS_CONTENT_RE.test(part));
  return Math.max(segments.length, 1);
}

export function countLines(text: string): number {
  if (!text) return 0;
  return text.split(/\r\n|\r|\n/).length;
}

export function computeStatistics(note: string): TextStatistics {
  const text = withoutHighlightTags(note);
  return {
    words: countWords(text),
    characters: countCharacters(text),
    letters: countLetters(text),
    sentences: countSentences(text),
    lines: countLines(text),
  };
}

export function formatStatLabel(value: number, singular: string, plural: string): string {
  return `${value.toLocaleString('en-US')} ${value === 1 ? singular : plural}`;
}
