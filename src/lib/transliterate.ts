import { romanToUrdu, romanize } from 'urdu-text-utils';
import type { TranslitTarget } from '../types';
import { UrduEngine, isContextSensitive, type LanguageFiles } from './urduEngine';
import { URDU_FREQ_LEXICON, URDU_RARE_LEXICON } from './urduLexicon';
import {
  ARABIC_PHRASES,
  ARABIC_ROMANIZATION,
  ARABIC_WORDS,
  HEBREW_PHRASES,
  HEBREW_ROMANIZATION,
  HEBREW_WORDS,
  URDU_ALT,
  URDU_OVERRIDES,
  URDU_PHRASES,
} from './transliterateData';

export type { TranslitTarget };

export const TRANSLIT_TARGETS: { id: TranslitTarget; label: string; short: string; language: string }[] = [
  { id: 'urdu', label: 'Urdu', short: 'اردو', language: 'Urdu' },
  { id: 'arabic', label: 'Arabic', short: 'العربية', language: 'Arabic' },
  { id: 'hebrew', label: 'Hebrew', short: 'עברית', language: 'Hebrew' },
];

export interface TransliterationResult {
  input: string;
  candidates: string[];
}

const WORD_RE = /^[A-Za-z][A-Za-z'0-9]*$/;
const LATIN_WORD_RE = /^[A-Za-z][A-Za-z'0-9]*/;
const HARAKAT_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08E1\u08E3-\u08FF]/g;
const ARABIC_SCRIPT_RE = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;

export function normalizeKey(word: string): string {
  return word.toLowerCase().replace(/[’`]/g, "'");
}

type TokenMatch = { len: number; options: string[] };

const ARABIC_MULTI: [string, string[]][] = [
  ['kh', ['خ']],
  ['gh', ['غ']],
  ['sh', ['ش']],
  ['th', ['ث', 'ذ']],
  ['dh', ['ذ', 'ظ']],
  ['ch', ['تش']],
  ['ph', ['ف']],
  ['aa', ['ا', 'آ']],
  ['ee', ['ي']],
  ['ii', ['ي']],
  ['oo', ['و']],
  ['uu', ['و']],
  ['ai', ['ي']],
  ['ay', ['ي']],
  ['au', ['و']],
  ['aw', ['و']],
];

const ARABIC_SINGLE: Record<string, string[]> = {
  b: ['ب'],
  t: ['ت', 'ط'],
  j: ['ج'],
  h: ['ح', 'ه'],
  d: ['د', 'ض'],
  r: ['ر'],
  z: ['ز', 'ذ', 'ظ', 'ض'],
  s: ['س', 'ص', 'ث'],
  f: ['ف'],
  q: ['ق'],
  k: ['ك'],
  l: ['ل'],
  m: ['م'],
  n: ['ن'],
  w: ['و'],
  v: ['ف'],
  y: ['ي'],
  p: ['ب'],
  g: ['غ', 'ج'],
  c: ['ك'],
  x: ['كس'],
  "'": ['ع', 'ء'],
};

const ARABIC_INITIAL_VOWELS: Record<string, string[]> = {
  a: ['ا', 'أ'],
  e: ['إ', 'ا'],
  i: ['إ', 'ا'],
  o: ['أ', 'و'],
  u: ['أ', 'و'],
};

const HEBREW_MULTI: [string, string[]][] = [
  ['sh', ['ש']],
  ['ch', ['ח']],
  ['kh', ['ח']],
  ['ts', ['צ']],
  ['tz', ['צ']],
  ['th', ['ת']],
  ['aa', ['א']],
  ['ee', ['י']],
  ['oo', ['ו']],
  ['ai', ['י']],
  ['ay', ['י']],
  ['au', ['ו']],
  ['aw', ['ו']],
];

const HEBREW_SINGLE: Record<string, string[]> = {
  b: ['ב'],
  g: ['ג'],
  d: ['ד'],
  h: ['ה'],
  v: ['ו'],
  z: ['ז'],
  t: ['ט', 'ת'],
  y: ['י'],
  k: ['כ', 'ק'],
  l: ['ל'],
  m: ['מ'],
  n: ['נ'],
  s: ['ס'],
  p: ['פ'],
  f: ['פ'],
  q: ['ק'],
  r: ['ר'],
  w: ['ו'],
  j: ['ג'],
  c: ['כ'],
  x: ['קס'],
  "'": ['ע', 'א'],
};

const HEBREW_INITIAL_VOWELS: Record<string, string[]> = {
  a: ['א'],
  e: ['ה'],
  i: ['י'],
  o: ['ו'],
  u: ['ו'],
};

function matchArabicToken(rest: string, atStart: boolean): TokenMatch {
  const lower = rest.toLowerCase();
  for (const [token, options] of ARABIC_MULTI) {
    if (lower.startsWith(token)) return { len: token.length, options };
  }
  const ch = lower[0];
  if (ARABIC_SINGLE[ch]) return { len: 1, options: ARABIC_SINGLE[ch] };
  if ('aeiou'.includes(ch)) {
    if (atStart) return { len: 1, options: ARABIC_INITIAL_VOWELS[ch] || ['ا'] };
    return { len: 1, options: [''] };
  }
  return { len: 1, options: [rest[0]] };
}

function matchHebrewToken(rest: string, atStart: boolean): TokenMatch {
  const lower = rest.toLowerCase();
  for (const [token, options] of HEBREW_MULTI) {
    if (lower.startsWith(token)) return { len: token.length, options };
  }
  const ch = lower[0];
  if (HEBREW_SINGLE[ch]) return { len: 1, options: HEBREW_SINGLE[ch] };
  if ('aeiou'.includes(ch)) {
    if (atStart) return { len: 1, options: HEBREW_INITIAL_VOWELS[ch] || ['א'] };
    return { len: 1, options: [''] };
  }
  return { len: 1, options: [rest[0]] };
}

/** Best-first enumeration of phonetic rule outputs, capped at `max`. */
function ruleCandidates(
  word: string,
  target: 'arabic' | 'hebrew',
  max: number,
): string[] {
  const results: string[] = [];
  const matcher = target === 'arabic' ? matchArabicToken : matchHebrewToken;
  const visit = (rest: string, out: string, atStart: boolean) => {
    if (results.length >= max) return;
    if (!rest) {
      if (out) results.push(out);
      return;
    }
    const match = matcher(rest, atStart);
    for (const option of match.options) {
      visit(rest.slice(match.len), out + option, false);
      if (results.length >= max) return;
    }
  };
  visit(word.toLowerCase(), '', true);
  return Array.from(new Set(results)).filter(Boolean);
}

const PHRASE_SOURCES: Record<TranslitTarget, Record<string, string>> = {
  urdu: URDU_PHRASES,
  arabic: ARABIC_PHRASES,
  hebrew: HEBREW_PHRASES,
};

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface CompiledPhrase {
  re: RegExp;
  value: string;
  length: number;
}

function compilePhrases(source: Record<string, string>): CompiledPhrase[] {
  return Object.entries(source)
    .map(([key, value]) => {
      const pattern = key
        .trim()
        .split(/\s+/)
        .map(escapeRegExp)
        .join('\\s+');
      return {
        re: new RegExp(`^${pattern}(?![A-Za-z'])`, 'i'),
        value,
        length: key.length,
      };
    })
    .sort((a, b) => b.length - a.length);
}

const COMPILED_PHRASES: Record<TranslitTarget, CompiledPhrase[]> = {
  urdu: compilePhrases(PHRASE_SOURCES.urdu),
  arabic: compilePhrases(PHRASE_SOURCES.arabic),
  hebrew: compilePhrases(PHRASE_SOURCES.hebrew),
};

/**
 * Convert one Romanized word into ranked candidate spellings for a target
 * language. The first candidate is the "best" one used by auto-commit.
 */
/** urdu-text-utils' rule engine has no c/x rules and leaves them as Latin.
 *  Normalise those English digraphs first so a phonetic Urdu word is produced. */
function urduRuleOutput(raw: string): string {
  let w = raw.toLowerCase().replace(/c(?!h)/g, 'ch').replace(/x/g, 'ks');
  return romanToUrdu(w);
}

export function transliterateWord(
  word: string,
  target: TranslitTarget,
  learned: Record<string, string> = {},
  maxCandidates = 8,
): string[] {
  const raw = word.trim();
  if (!raw || !WORD_RE.test(raw)) return [];
  const key = normalizeKey(raw);
  const out: string[] = [];
  const push = (value: string | null | undefined) => {
    if (!value) return;
    if (out.length >= maxCandidates) return;
    if (!out.includes(value)) out.push(value);
  };

  push(learned[key]);

  if (target === 'urdu') {
    push(URDU_OVERRIDES[key]);
    // Frequency-ranked lexicon of common Urdu words (Dragon745 dictionary +
    // khazeena unigram frequencies). The most frequent spelling comes first.
    const freq = URDU_FREQ_LEXICON[key];
    if (freq) for (const candidate of freq.split('|')) push(candidate);
    push(urduRuleOutput(raw));
    for (const alt of URDU_ALT[key] || []) push(alt);
    push(ARABIC_WORDS[key]);
    // Rare dictionary entries are offered only after the rule-based candidates.
    push(URDU_RARE_LEXICON[key]);
  } else if (target === 'arabic') {
    push(ARABIC_WORDS[key]);
    for (const candidate of ruleCandidates(key, 'arabic', maxCandidates)) push(candidate);
  } else if (target === 'hebrew') {
    push(HEBREW_WORDS[key]);
    for (const candidate of ruleCandidates(key, 'hebrew', maxCandidates)) push(candidate);
  }
  return out.slice(0, maxCandidates);
}

let urduEngine: UrduEngine | null = null;

/** Until this finishes, Urdu uses the word lists in transliterateWord. */
export async function loadUrduEngine(files: LanguageFiles): Promise<void> {
  urduEngine = await UrduEngine.load(files);
}

export interface WordReading {
  candidates: string[];
  /** Good enough for Space to insert the first candidate. */
  commit: boolean;
}

/** Candidates for a word being typed, given the text around it. */
export function readWord(
  word: string,
  target: TranslitTarget,
  learned: Record<string, string> = {},
  before = '',
  after = '',
): WordReading {
  const listed = transliterateWord(word, target, learned, 8);
  if (target !== 'urdu' || !urduEngine) return { candidates: listed, commit: listed.length > 0 };
  // Some listed words use Arabic kaf and yeh, which look the same as the Urdu ones.
  const urduLetters = listed.map((text) => text.replace(/ك/g, 'ک').replace(/[يى]/g, 'ی'));
  // Emphasis marks don't separate a word from its neighbours.
  const plain = (text: string) => text.replace(/[*_~=]+/g, '');
  const result = urduEngine.lookupInContext(word, learned, plain(before), plain(after));
  return {
    candidates: Array.from(new Set([...result.choices, ...urduLetters])).slice(0, 8),
    commit: urduEngine.commits(word, result),
  };
}

/** Phrases such as "assalam o alaikum" also change the text before the word. */
export function readPhrase(
  word: string,
  target: TranslitTarget,
  learned: Record<string, string>,
  before: string,
): { length: number; value: string } | null {
  return target === 'urdu' && urduEngine ? urduEngine.phrase(word, before, learned) : null;
}

/** One choice for a word like "sher" (lion or verse) shouldn't become a rule. */
export function shouldLearn(word: string, target: TranslitTarget): boolean {
  return target !== 'urdu' || !urduEngine || !isContextSensitive(word);
}

export function bestTransliteration(
  word: string,
  target: TranslitTarget,
  learned: Record<string, string> = {},
): string | null {
  const candidates = transliterateWord(word, target, learned, 1);
  return candidates[0] || null;
}

/** Code, link addresses, web and email addresses, and HTML tags. */
const KEEP_RE = /(```[\s\S]*?(?:```|$)|`[^`\n]+`|(?<=\])\([^)\n]*\)|<\/?[A-Za-z][^>\n]*>|\b[a-z]+:\/\/\S+|\bwww\.\S+|\S+@\S+)/i;

/**
 * Convert every Romanized word (and known phrases) in a block of text.
 * Non-Latin text, punctuation, whitespace, numbers, code and links are kept.
 */
export function transliterateText(
  text: string,
  target: TranslitTarget,
  learned: Record<string, string> = {},
): string {
  return text
    .split(KEEP_RE)
    .map((part, i) => {
      if (i % 2) return part;
      return target === 'urdu' && urduEngine ? urduEngine.convert(part, learned) : convertWords(part, target, learned);
    })
    .join('');
}

function convertWords(text: string, target: TranslitTarget, learned: Record<string, string>): string {
  const phrases = COMPILED_PHRASES[target];
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/[A-Za-z]/.test(ch)) {
      const tail = text.slice(i);
      let replaced = false;
      for (const phrase of phrases) {
        const match = phrase.re.exec(tail);
        if (match) {
          out += phrase.value;
          i += match[0].length;
          replaced = true;
          break;
        }
      }
      if (replaced) continue;
      const wordMatch = LATIN_WORD_RE.exec(tail);
      if (wordMatch) {
        const candidates = transliterateWord(wordMatch[0], target, learned, 1);
        out += candidates[0] || wordMatch[0];
        i += wordMatch[0].length;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

const REVERSE_LOOKUP: Record<string, string> = {};

function addReverse(map: Record<string, string | string[]>): void {
  for (const [roman, script] of Object.entries(map)) {
    const values = Array.isArray(script) ? script : [script];
    for (const value of values) {
      if (!value) continue;
      if (!(value in REVERSE_LOOKUP)) REVERSE_LOOKUP[value] = roman;
    }
  }
}

addReverse(URDU_OVERRIDES);
for (const [roman, values] of Object.entries(URDU_ALT)) {
  for (const value of values) {
    if (!(value in REVERSE_LOOKUP)) REVERSE_LOOKUP[value] = roman;
  }
}
addReverse(ARABIC_WORDS);
addReverse(HEBREW_WORDS);

const REVERSE_PHRASES: { script: string; roman: string }[] = [];
for (const source of [URDU_PHRASES, ARABIC_PHRASES, HEBREW_PHRASES]) {
  for (const [roman, script] of Object.entries(source)) {
    REVERSE_PHRASES.push({ script, roman });
  }
}
REVERSE_PHRASES.sort((a, b) => b.script.length - a.script.length);

function mapCharacters(text: string, map: Record<string, string>): string {
  let out = '';
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ch === '\u0644' && chars[i + 1] === '\u0627' && map === ARABIC_ROMANIZATION) {
      out += 'la';
      i += 1;
      continue;
    }
    out += map[ch] ?? ch;
  }
  return out;
}

/**
 * Best-effort reverse transliteration: Arabic-script text to Latin.
 * Known words use the curated dictionaries; other Arabic-script runs fall
 * back to urdu-text-utils romanization (dictionary + character rules).
 */
export function toLatin(text: string): string {
  let out = text;
  for (const entry of REVERSE_PHRASES) {
    if (out.includes(entry.script)) out = out.split(entry.script).join(entry.roman);
  }
  out = out.replace(
    /[\p{Script=Arabic}\p{Script=Hebrew}][\p{Script=Arabic}\p{Script=Hebrew}\p{M}]*/gu,
    (token) => {
      if (REVERSE_LOOKUP[token]) return REVERSE_LOOKUP[token];
      const clean = token.replace(HARAKAT_RE, '');
      if (REVERSE_LOOKUP[clean]) return REVERSE_LOOKUP[clean];
      if (isHebrew(clean)) {
        return mapCharacters(clean, HEBREW_ROMANIZATION);
      }
      if (isArabicScript(clean)) {
        const mapped = mapCharacters(clean, ARABIC_ROMANIZATION);
        // Prefer the dictionary-backed romanizer when available.
        const libraryRoman = romanize(clean);
        return libraryRoman || mapped;
      }
      return token;
    },
  );
  return out;
}

function isHebrew(text: string): boolean {
  return /[\u0590-\u05FF]/.test(text);
}

function isArabicScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

export function hasArabicScript(text: string): boolean {
  return ARABIC_SCRIPT_RE.test(text);
}

export function stripDiacritics(text: string): string {
  return text.replace(HARAKAT_RE, '');
}

export function hasDiacritics(text: string): boolean {
  HARAKAT_RE.lastIndex = 0;
  return HARAKAT_RE.test(text);
}

export function toHtmlEntities(text: string): string {
  return Array.from(text)
    .map((ch) => {
      const cp = ch.codePointAt(0) ?? 0;
      if (cp > 126 || cp < 32 || ch === '&' || ch === '<' || ch === '>') {
        return `&#${cp};`;
      }
      return ch;
    })
    .join('');
}

export function htmlEntityToText(target: string, allowed: string[]): string {
  let out = '';
  const escaped = allowed.map((s) => escapeRegExp(s)).join('');
  const re = new RegExp(`<[^>]+>|&#?[A-Za-z0-9]+;|[<>&]${escaped ? `|[${escaped}]` : ''}`, 'g');
  let last = 0;
  for (const match of target.matchAll(re)) {
    out += target.slice(last, match.index);
    out += match[0];
    last = (match.index ?? 0) + match[0].length;
  }
  out += target.slice(last);
  return out;
}

export function transliterationTargetLabel(target: TranslitTarget): string {
  return TRANSLIT_TARGETS.find((t) => t.id === target)?.label || target;
}
