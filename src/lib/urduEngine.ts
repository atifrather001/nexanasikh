/**
 * Offline Roman Urdu reader, ported from NexaPage (nexapage/urdu.py,
 * translit.py and context_model.py). It combines a reviewed dictionary, a
 * statistical model of how Urdu letters are written in Roman, word frequency
 * and the neighbouring words. Nothing is sent anywhere.
 *
 * tests/urduEngine.test.ts checks it against answers from NexaPage itself.
 */

/** File name (without .gz) to its text; see public/language. */
export type LanguageFiles = Record<string, string>;

export interface RomanResult {
  choices: string[];
  /** A reviewed answer: safe to insert without asking. */
  automatic: boolean;
  source: string;
  /** The first choice is a real Urdu word that fits the spelling well. */
  confident?: boolean;
  scores?: number[];
}

type Learned = Record<string, string>;

const LETTERS = '\\u0621-\\u063a\\u0641-\\u064a\\u066e-\\u066f\\u0671-\\u06d3\\u06d5\\u06ee-\\u06ef\\u06fa-\\u06fc';
const MARKS = '\\u064b-\\u065f\\u0670\\u200c\\u200d';
const TOKEN = `[${LETTERS}][${LETTERS}${MARKS}]*`;
const TOKEN_ONLY = new RegExp(`^${TOKEN}$`);
const ROMAN = "[A-Za-z]+(?:['’][A-Za-z]+)*";
const urduWords = (text: string): string[] => text.match(new RegExp(TOKEN, 'g')) || [];

const NORMAL: Record<string, string> = {
  'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ه': 'ہ', 'ـ': '', '\u200c': '', '\u200d': '',
};

export function normaliseUrdu(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u064a\u0649\u0643\u0647\u0640\u200c\u200d]/g, (c) => NORMAL[c])
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g, '');
}

const normaliseRoman = (text: string) => text.toLowerCase().replace(/’/g, "'").trim();

// ---------- spelling shapes ----------

const ROMAN_OF: Record<string, string> = {
  'آ': 'a', 'ا': 'a', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ٹ': 't', 'ث': 's', 'ج': 'j', 'چ': 'ch',
  'ح': 'h', 'خ': 'kh', 'د': 'd', 'ڈ': 'd', 'ذ': 'z', 'ر': 'r', 'ڑ': 'r', 'ز': 'z', 'ژ': 'zh',
  'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh',
  'ف': 'f', 'ق': 'q', 'ک': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ں': 'n',
  'و': 'o', 'ہ': 'h', 'ھ': 'h', 'ء': '', 'ؤ': 'o', 'ئ': 'i', 'ی': 'i', 'ے': 'e',
};

function romanShape(text: string): string {
  return normaliseRoman(text)
    .replace(/ph/g, 'f').replace(/q/g, 'k').replace(/[wv]/g, 'o').replace(/y/g, 'i')
    .replace(/([a-z])\1+/g, '$1');
}
const skeleton = (text: string) => romanShape(text).replace(/[aeiou']/g, '');
const romanised = (word: string) => Array.from(word, (c) => ROMAN_OF[c] ?? c).join('');
const vowelShape = (key: string) => key.replace(/([aeiou])\1+/g, '$1');

function deletions(word: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < word.length; i += 1) out.add(word.slice(0, i) + word.slice(i + 1));
  return out;
}

/** Edit distance that counts two swapped neighbours as one edit. */
function editDistance(a: string, b: string): number {
  let older: number[] | null = null;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (older && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, older[j - 2] + 1);
      row.push(v);
    }
    older = prev;
    prev = row;
  }
  return prev[b.length];
}

/** Roman -ay/-ey and -ein say which Urdu ending is meant. */
function endingCompatible(key: string, word: string): boolean {
  if (/(ay|ey)$/.test(key)) return word.endsWith('ے');
  if (/(ein|ain|ayn)$/.test(key)) return word.endsWith('یں');
  return true;
}

// ---------- reviewed special cases ----------

/** Spellings with several common meanings; the neighbouring words decide. */
const AMBIGUOUS: Record<string, string[]> = {
  taref: ['تعریف', 'طرف', 'تعارف'],
  naye: ['نئے', 'نے'],
  tek: ['تک', 'ٹھیک', 'ٹیک'],
  sher: ['شیر', 'شعر'],
  aam: ['عام', 'آم'],
  hal: ['حل', 'حال', 'ہل'],
  haal: ['حال', 'ہال'],
  per: ['پر', 'پیر', 'پڑ'],
  aman: ['امن', 'امان'],
  baray: ['بڑے', 'بارے'],
  daal: ['دال', 'ڈال'],
  bahar: ['باہر', 'بہار'],
};
const KE = ['کے', 'کہ'];
const ALTERNATES: Record<string, string[]> = { ke: KE, kay: KE, k: KE };

const own = <T,>(map: Record<string, T>, key: string): T | undefined =>
  Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;

/** Words whose reading depends on the sentence, so one choice isn't a rule. */
export function isContextSensitive(word: string): boolean {
  const key = normaliseRoman(word);
  return Boolean(own(AMBIGUOUS, key) || own(ALTERNATES, key));
}

/** [Urdu already written, Roman words that complete the phrase, whole phrase] */
const PHRASES: [string[], string[], string][] = [
  [['السلام وہ', 'السلام و', 'السلام'], ['alaikum', 'alaykum', 'alikum', 'alaikom', 'aleikum', 'alaykom'], 'السلام علیکم'],
  [['وعلیکم'], ['assalam', 'asalam', 'salam', 'salaam', 'assalaam'], 'وعلیکم السلام'],
  [['کتب'], ['khana', 'khaana'], 'کتب خانہ'],
  [['بارہ', 'برا', 'براہ'], ['karam', 'karm'], 'براہ کرم'],
  [['بارہ', 'برا', 'براہ'], ['meharbani', 'mehrbani', 'mehrabani'], 'براہ مہربانی'],
];

function addIzafat(word: string): string {
  if (word.endsWith('ہ') && !word.endsWith('اہ')) return `${word.slice(0, -1)}ۂ`;
  if (/[او]$/.test(word)) return `${word}ئے`;
  return `${word}\u0650`;
}

/** Text to replace just before the word, and the whole phrase. */
function phraseReading(word: string, before: string): [string, string] | null {
  const key = normaliseRoman(word);
  if (key === 'e') {
    // A lone "e" after a noun is an izafat: "wazir e azam".
    const noun = new RegExp(`(${TOKEN}) $`).exec(before);
    return noun ? [noun[0], addIzafat(noun[1])] : null;
  }
  for (const [leads, romans, value] of PHRASES) {
    if (!romans.includes(key)) continue;
    for (const lead of leads) {
      if (new RegExp(`(?:^|[^${LETTERS}${MARKS}])${lead} $`).test(before)) return [`${lead} `, value];
    }
  }
  return null;
}

const IZAFAT = /(?<![A-Za-z0-9@./-])([A-Za-z]+)-(e|i|o)-([A-Za-z]+)(?![A-Za-z0-9@/-])/g;

/** Turn Rekhta's scholarly signs (ñ, .D, KH) into everyday Roman spelling. */
function plainRoman(text: string): string {
  if (!/ñ|\.[DT]|KH[a-z]|[a-z]KH|\b[DTG][a-z]*[a-z]\.[a-z]/.test(text)) return text;
  return text
    .replace(/\.D(h?)/g, 'r$1').replace(/ñ/g, 'n').replace(/KH/g, 'kh')
    .replace(/(?<=[a-z])\.(?=[a-z])/g, '');
}

const SPEECH = new Set(['کہا', 'کہیے', 'کہیں', 'کہتا', 'کہتی', 'کہتے', 'بتایا', 'پوچھا', 'سوچا', 'لگا', 'مانا', 'لکھا', 'سنا', 'فرمایا']);
const THAT_PHRASES = new Set(['پتا ہے', 'پتہ ہے', 'معلوم ہے', 'امید ہے', 'لگتا ہے', 'سنا ہے', 'جانتے ہیں', 'جانتا ہوں', 'کہا تھا']);
const PRONOUNS = new Set(['آپ', 'اس', 'ان', 'کس', 'جس', 'جن', 'کسی']);
const NE_PRONOUNS = new Set(['میں', 'ہم', 'آپ', 'تم', 'اس', 'ان', 'کس', 'جن', 'جس']);

/** Small reviewed patterns for ambiguous words. */
function contextHint(key: string, left: string[], right: string[]): string | null {
  const last = left[left.length - 1];
  const beforeLast = left[left.length - 2];
  const [next, after] = right;
  const among = (word: string | undefined, list: string) => word !== undefined && list.split(' ').includes(word);
  if (key === 'naye' && among(next, 'کپڑے جوتے دوست مکان گھر') && among(after, 'پہنوں خریدوں لوں بناؤں دیکھوں لائیں')) return 'نئے';
  if (key === 'aam') {
    if (among(last, 'میں ہم تم وہ آپ') && among(next, 'کھاتا کھاتی کھاتے کھاؤں کھائیں خریدتا خریدتی')) return 'آم';
    if (among(next, 'آدمی لوگ طور حالات بات رواج')) return 'عام';
  }
  if (key === 'hal' && among(beforeLast, 'آپ تم اس ان میرا میری') && last === 'کا' && among(next, 'کیسا کیا')) return 'حال';
  if (key === 'sher') {
    if (among(next, 'سناؤ پڑھو لکھو سنائیں پڑھیں')) return 'شعر';
    if (left.includes('جنگل') || among(next, 'دھاڑتا دھاڑا شکار')) return 'شیر';
  }
  if (key === 'tek' && last === 'جب' && next === 'ہو' && among(after, 'جاؤ جائیں گیا گئے')) return 'ٹھیک';
  return null;
}

const unique = (words: Iterable<string>, limit = 6): string[] => Array.from(new Set(words)).slice(0, limit);
const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- statistical reader ----------

const MAX_CHUNK = 4; // Roman letters one Urdu letter may stand for
const BACKOFF = 8; // strength of the letter's overall statistics
const FLOOR = -13; // log probability of an unseen letter/spelling pair
const BEAM = 90;
const LETTER_WEIGHT = 0.8;
const END = '$';

type Table = Map<string, number>;
const EMPTY: Table = new Map();

function addTo(table: Table, key: string, value: number): void {
  table.set(key, (table.get(key) || 0) + value);
}
function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
function grouped(map: Map<string, Table>, key: string): Table {
  let table = map.get(key);
  if (!table) map.set(key, (table = new Map()));
  return table;
}

/**
 * Letter statistics say how each Urdu letter tends to be written in Roman, and
 * word frequency says which Urdu words are likely. Known words come from a
 * letter tree; names and other new words are spelled out letter by letter.
 */
class Reader {
  private channel = new Map<string, Table>();
  private backoff = new Map<string, Table>();
  private letters = new Map<string, Table>();
  // Letter tree in flat arrays: node 0 is the root.
  private words: string[];
  private char: string[] = [''];
  private child: number[] = [0];
  private sibling: number[] = [0];
  private word: number[] = [-1];

  constructor(statistics: string, readonly prior: Map<string, number>) {
    const counts = new Map<string, Table>();
    const overall = new Map<string, Table>();
    for (const line of statistics.split('\n')) {
      if (!line) continue;
      const [char, follow, chunk, value] = line.split('\t');
      grouped(counts, char + follow).set(chunk, Number(value));
      addTo(grouped(overall, char), chunk, Number(value));
    }
    const share = new Map<string, Table>();
    for (const [char, chunks] of overall) {
      const total = sum(chunks.values());
      share.set(char, new Map(Array.from(chunks, ([k, v]) => [k, v / total])));
      this.backoff.set(char, new Map(Array.from(chunks, ([k, v]) => [k, Math.log(v / total)])));
    }
    for (const [pair, chunks] of counts) {
      const total = sum(chunks.values()) + BACKOFF;
      this.channel.set(pair, new Map(
        Array.from(share.get(pair[0])!, ([k, p]) => [k, Math.log(((chunks.get(k) || 0) + BACKOFF * p) / total)]),
      ));
    }

    this.words = Array.from(prior.keys()).sort(byCode);
    const bigrams = new Map<string, Table>();
    let path = [0];
    let previous = '';
    this.words.forEach((word, index) => {
      let shared = 0;
      while (shared < previous.length && word[shared] === previous[shared]) shared += 1;
      path = path.slice(0, shared + 1);
      for (let i = shared; i < word.length; i += 1) {
        const parent = path[i];
        const node = this.char.length;
        this.char.push(word[i]);
        this.child.push(0);
        this.sibling.push(this.child[parent]);
        this.word.push(-1);
        this.child[parent] = node;
        path.push(node);
      }
      this.word[path[word.length]] = index;
      previous = word;
      for (let i = 0; i <= word.length; i += 1) addTo(grouped(bigrams, i ? word[i - 1] : '^'), word[i] ?? END, 1);
    });
    for (const [a, row] of bigrams) {
      const total = sum(row.values());
      this.letters.set(a, new Map(Array.from(row, ([b, v]) => [b, Math.log(v / total)])));
    }
  }

  private emissions(char: string, follow: string): Table {
    return this.channel.get(char + follow) || this.backoff.get(char) || EMPTY;
  }

  /** Log probability that this Urdu word would be written this way. */
  score(roman: string, urdu: string): number {
    const n = roman.length;
    let row = new Map<number, number>([[0, 0]]);
    for (let j = 0; j < urdu.length; j += 1) {
      const table = this.emissions(urdu[j], urdu[j + 1] ?? END);
      const next = new Map<number, number>();
      for (const [i, value] of row) {
        for (let k = 0; k <= Math.min(MAX_CHUNK, n - i); k += 1) {
          const p = table.get(roman.slice(i, i + k));
          if (p !== undefined && value + p > (next.get(i + k) ?? -1e9)) next.set(i + k, value + p);
        }
      }
      row = next;
    }
    return row.get(n) ?? FLOOR * 2;
  }

  /** Best known Urdu words, as [spelling score + word frequency, word]. */
  read(roman: string, limit = 8): [number, string][] {
    const n = roman.length;
    // A state is a tree node whose own letter is still to be read.
    const layers = Array.from({ length: n + 1 }, () => new Map<number, number>());
    for (let node = this.child[0]; node; node = this.sibling[node]) layers[0].set(node, 0);
    const found = new Map<string, number>();
    for (let i = 0; i <= n; i += 1) {
      let pending = layers[i];
      while (pending.size) {
        const silent = new Map<number, number>();
        const states = Array.from(pending).sort((a, b) => b[1] - a[1]).slice(0, BEAM);
        for (const [node, value] of states) {
          const char = this.char[node];
          if (this.word[node] >= 0 && n - i <= MAX_CHUNK) {
            const p = this.emissions(char, END).get(roman.slice(i));
            if (p !== undefined) {
              const word = this.words[this.word[node]];
              const score = value + p + this.prior.get(word)!;
              if (score > (found.get(word) ?? -1e9)) found.set(word, score);
            }
          }
          for (let next = this.child[node]; next; next = this.sibling[next]) {
            const table = this.emissions(char, this.char[next]);
            for (let k = 0; k <= Math.min(MAX_CHUNK, n - i); k += 1) {
              const p = table.get(roman.slice(i, i + k));
              if (p === undefined) continue;
              const layer = k ? layers[i + k] : silent;
              if (value + p > (layer.get(next) ?? -Infinity)) layer.set(next, value + p);
            }
          }
        }
        pending = silent;
      }
    }
    return Array.from(found, ([w, v]): [number, string] => [v, w])
      .sort((a, b) => b[0] - a[0] || byCode(b[1], a[1]))
      .slice(0, limit);
  }

  /** Letter-by-letter reading for names and words not in the vocabulary. */
  spell(roman: string): string {
    const n = roman.length;
    const layers = Array.from({ length: n + 1 }, () => new Map<string, number>());
    for (const [char, p] of this.letters.get('^') || EMPTY) layers[0].set(char, LETTER_WEIGHT * p);
    let best = -1e9;
    let answer = '';
    for (let i = 0; i <= n; i += 1) {
      let pending = layers[i];
      // Bound silent letters: a written letter is rarely unpronounced.
      for (let round = 0; round < 2; round += 1) {
        const silent = new Map<string, number>();
        const states = Array.from(pending).sort((a, b) => b[1] - a[1]).slice(0, BEAM);
        for (const [text, value] of states) {
          const last = text[text.length - 1];
          for (const [follow, p] of this.letters.get(last) || EMPTY) {
            const table = this.emissions(last, follow);
            for (let k = 0; k <= Math.min(MAX_CHUNK, n - i); k += 1) {
              const q = table.get(roman.slice(i, i + k));
              if (q === undefined) continue;
              const score = value + q + LETTER_WEIGHT * p;
              if (follow === END) {
                if (i + k === n && score > best) {
                  best = score;
                  answer = text;
                }
                continue;
              }
              const layer = k ? layers[i + k] : silent;
              if (score > (layer.get(text + follow) ?? -1e9)) layer.set(text + follow, score);
            }
          }
        }
        pending = silent;
      }
    }
    return answer;
  }
}

// ---------- neighbouring words ----------

interface Rank {
  choices: string[];
  observed: boolean;
  strongTwoSided: boolean;
  strongLeft: boolean;
}

/** Counts of common Urdu words, pairs and triples. */
class ContextModel {
  readonly counts = new Map<string, number>();

  constructor(files: LanguageFiles) {
    for (const [name, text] of Object.entries(files)) {
      if (!/^(uni|bi|tri)-\d+\.tsv$/.test(name)) continue;
      for (const line of text.split('\n')) {
        const tab = line.lastIndexOf('\t');
        if (tab > 0) this.counts.set(line.slice(0, tab), Number(line.slice(tab + 1)));
      }
    }
  }

  count(...words: string[]): number {
    return this.counts.get(words.join('\t')) || 0;
  }

  rank(candidates: string[], left: string[], right: string[]): Rank {
    const none = { choices: candidates, observed: false, strongTwoSided: false, strongLeft: false };
    if (!candidates.length || !(left.length || right.length)) return none;
    const before = left[left.length - 1];
    const scored = candidates.map((value, i) => {
      const words = value.split(/\s+/);
      const first = words[0];
      const last = words[words.length - 1];
      const l = left.length ? this.count(before, first) : 0;
      const r = right.length ? this.count(last, right[0]) : 0;
      const lt = left.length >= 2 ? this.count(left[left.length - 2], before, first) : 0;
      const bridge = left.length && right.length && words.length === 1 ? this.count(before, first, right[0]) : 0;
      const rt = right.length >= 2 ? this.count(last, right[0], right[1]) : 0;
      // Common particles shouldn't always beat a rarer word that fits.
      const rightScore = Math.log1p(r) - (r ? 0.14 * Math.log1p(this.count(last)) : 0);
      const score = Math.log1p(l) + rightScore + 1.3 * Math.log1p(lt) + 1.45 * Math.log1p(bridge) + 1.1 * Math.log1p(rt) - 0.28 * i;
      return { score, i, value, l, r, lt, bridge, rt };
    }).sort((a, b) => b.score - a.score || a.i - b.i);
    const top = scored[0];
    if (!(top.l || top.r || top.lt || top.bridge || top.rt)) return none;
    const margin = top.score - (scored[1]?.score ?? 0);
    return {
      choices: scored.map((s) => s.value),
      observed: true,
      strongTwoSided: margin >= 2 && top.l >= 6 && top.r >= 6 && top.bridge >= 3,
      strongLeft: margin >= 2.2 && top.l >= 30 && top.lt >= 8,
    };
  }
}

// ---------- the engine ----------

const TRAINING_TOKENS = 6000356; // size of the text the context counts came from
const PRIOR_WEIGHT = 0.8;
const ATTESTED_BONUS = 3;
const CONTEXT_WEIGHT = 0.6;
const WORST_PER_LETTER = 3;

interface Curated {
  roman: Record<string, string[]>;
  inflections: Record<string, string[]>;
  corrections: Record<string, string>;
}

export class UrduEngine {
  private roman!: Map<string, string[]>;
  private inflections!: Map<string, string[]>;
  private corrections!: Set<string>;
  private words = new Set<string>();
  private freq = new Map<string, number>();
  private expanded = new Map<string, string[]>();
  private expandedAliases = new Map<string, string[]>();
  private aliases = new Map<string, [string, string][]>();
  private typos = new Map<string, Set<string>>();
  private index = new Map<string, [string, string][]>();
  private context!: ContextModel;
  private reader!: Reader;
  private cache = new Map<string, RomanResult>();

  private constructor() {}

  /** Takes about a second in all, so pause between steps to keep typing smooth. */
  static async load(files: LanguageFiles): Promise<UrduEngine> {
    const engine = new UrduEngine();
    for (const _ of engine.build(files)) await new Promise((resolve) => setTimeout(resolve));
    return engine;
  }

  private *build(files: LanguageFiles): Generator<void> {
    const curated = JSON.parse(files['curated.json']) as Curated;
    this.roman = new Map(Object.entries(curated.roman));
    this.inflections = new Map(Object.entries(curated.inflections));
    this.corrections = new Set(Object.keys(curated.corrections));

    for (const line of files['ur.dic'].split('\n').slice(1)) {
      const word = normaliseUrdu(line.trim().split('/')[0]);
      if (TOKEN_ONLY.test(word)) this.words.add(word);
    }
    for (const line of files['urdu_frequency.txt'].split('\n')) {
      const space = line.lastIndexOf(' ');
      if (space < 1) continue;
      const word = normaliseUrdu(line.slice(0, space));
      if (TOKEN_ONLY.test(word)) this.freq.set(word, Math.max(Number(line.slice(space + 1)), this.freq.get(word) || 0));
    }
    for (const value of [...Array.from(this.roman.values(), (v) => v[0]), ...Object.values(curated.corrections)]) {
      for (const word of urduWords(value)) this.words.add(normaliseUrdu(word));
    }
    yield;
    this.loadExpanded(files);
    yield;
    this.context = new ContextModel(files);
    yield;
    this.reader = this.makeReader(files['translit.tsv']);
    yield;

    const push = <T,>(map: Map<string, T[]>, key: string, value: T) => {
      const list = map.get(key);
      if (list) list.push(value);
      else map.set(key, [value]);
    };
    for (const key of this.expanded.keys()) if (key.length >= 3) push(this.expandedAliases, vowelShape(key), key);
    for (const [key, values] of this.roman) {
      push(this.aliases, romanShape(key), [key, values[0]]);
      if (!/^[a-z]{3,}$/i.test(key)) continue;
      for (const variant of deletions(key)) {
        const near = this.typos.get(variant);
        if (near) near.add(key);
        else this.typos.set(variant, new Set([key]));
      }
    }
    yield;
    for (const word of this.words) {
      if (this.corrections.has(word) || word.length < 2) continue;
      const roman = romanised(word);
      const bones = skeleton(roman);
      if (bones.length >= 2) push(this.index, bones, [word, romanShape(roman)]);
    }
    for (const entries of this.index.values()) {
      entries.sort((a, b) => (this.freq.get(b[0]) || 0) - (this.freq.get(a[0]) || 0) || byCode(a[0], b[0]));
    }
  }

  /** Attested and mined spellings: suggestions, not reviewed answers. */
  private loadExpanded(files: LanguageFiles): void {
    type Order = [number, number, number, string];
    const compare = (a: Order, b: Order) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || byCode(a[3], b[3]);
    const entries = new Map<string, Map<string, Order>>();
    for (const [name, text] of Object.entries(files)) {
      const priority = name.startsWith('dakshina-') ? 0 : name.startsWith('indiccorp-') ? 1 : -1;
      if (priority < 0) continue;
      for (const line of text.split('\n')) {
        const [key, word, score] = line.split('\t');
        if (!score || !/^[a-z]{2,40}$/.test(key) || !TOKEN_ONLY.test(word) || this.corrections.has(word)) continue;
        const order: Order = [priority, -Number(score), -(this.freq.get(word) || 0), word];
        let words = entries.get(key);
        if (!words) entries.set(key, (words = new Map()));
        const seen = words.get(word);
        if (!seen || compare(order, seen) < 0) words.set(word, order);
      }
    }
    for (const [key, words] of entries) {
      this.expanded.set(key, Array.from(words.values()).sort(compare).map((o) => o[3]));
    }
  }

  private makeReader(statistics: string): Reader {
    const listed = sum(this.freq.values()) || 1;
    const vocabulary = new Set<string>([...this.words, ...this.freq.keys()]);
    for (const key of this.context.counts.keys()) if (!key.includes('\t')) vocabulary.add(key);
    for (const values of this.expanded.values()) for (const word of values) vocabulary.add(normaliseUrdu(word));
    const prior = new Map<string, number>();
    for (const word of vocabulary) {
      // A word cannot start with a bare hamza seat; skip such list errors.
      if (!TOKEN_ONLY.test(word) || 'ئءؤںھےۓ'.includes(word[0]) || this.corrections.has(word)) continue;
      prior.set(word, PRIOR_WEIGHT * Math.log(
        this.context.count(word) / TRAINING_TOKENS / 2 + (this.freq.get(word) || 0) / listed / 2 + (this.words.has(word) ? 4e-7 : 2e-7),
      ));
    }
    return new Reader(statistics, prior);
  }

  private known(word: string): boolean {
    const w = normaliseUrdu(word);
    return w.length < 2 || (!this.corrections.has(w) && this.words.has(w));
  }

  private typoCandidates(key: string): string[] {
    if (!/^[a-z]{4,32}$/.test(key)) return [];
    const near = new Set(this.typos.get(key));
    for (const variant of deletions(key)) {
      for (const other of this.typos.get(variant) || []) near.add(other);
      if (this.roman.has(variant)) near.add(variant);
    }
    const scored = new Map<string, number>();
    for (const spelling of near) {
      if (editDistance(key, spelling) !== 1) continue;
      const word = this.roman.get(spelling)![0];
      if (endingCompatible(key, word)) scored.set(word, sum(word.split(' ').map((w) => Math.log1p(this.freq.get(w) || 0))));
    }
    return Array.from(scored).sort((a, b) => b[1] - a[1] || byCode(a[0], b[0])).slice(0, 6).map((s) => s[0]);
  }

  private listed(key: string): RomanResult {
    const result = (choices: string[], automatic: boolean, source: string): RomanResult => ({ choices, automatic, source });
    const ambiguous = own(AMBIGUOUS, key);
    if (ambiguous) return result(ambiguous, false, 'Spelling variants');
    const reviewed = this.roman.get(key);
    if (reviewed) {
      const others = reviewed.slice(1).filter((v) => urduWords(v).every((w) => this.known(w)));
      return result(unique([reviewed[0], ...others]), true, 'Dictionary');
    }
    const inflected = this.inflections.get(key);
    if (inflected) return result(inflected.slice(0, 6), false, 'Inflection variants');
    const shape = romanShape(key);
    const aliases = (this.aliases.get(shape) || []).map((a) => a[1]).filter((v) => endingCompatible(key, v));
    const exact = this.expanded.get(key) || [];
    if (aliases.length) {
      const values = Array.from(new Set(aliases));
      if (exact.some((v) => !values.includes(v))) return result(unique([...values, ...exact]), false, 'Expanded dictionary');
      return result(values.slice(0, 6), values.length === 1, 'Spelling variant');
    }
    if (exact.length) return result(exact.slice(0, 6), false, 'Expanded dictionary');
    if (!/^[a-z']{3,40}$/.test(key)) return result([], false, '');
    const variants = new Set<string>();
    for (const spelling of this.expandedAliases.get(vowelShape(key)) || []) {
      for (const word of this.expanded.get(spelling)!) if (endingCompatible(key, word)) variants.add(word);
    }
    if (variants.size) {
      const sorted = Array.from(variants).sort((a, b) => (this.freq.get(b) || 0) - (this.freq.get(a) || 0) || byCode(a, b));
      return result(sorted.slice(0, 6), false, 'Expanded spelling variants');
    }
    const near = this.typoCandidates(key);
    const ranked = (this.index.get(skeleton(key)) || []).slice(0, 250).map(([word, roman]) => {
      const distance = editDistance(shape, roman);
      let score = distance - Math.min(0.85, Math.log1p(this.freq.get(word) || 0) / 12);
      if (!endingCompatible(key, word)) score += 2;
      else if (/(nay|ney|tay|tey)$/.test(key) && !word.endsWith(/(nay|ney)$/.test(key) ? 'نے' : 'تے')) score += 0.5;
      return { score, distance, word };
    }).sort((a, b) => a.score - b.score || a.distance - b.distance || byCode(a.word, b.word));
    return result(unique([...near, ...ranked.slice(0, 6).map((r) => r.word)]), false, near.length ? 'Spelling suggestions' : 'Phonetic dictionary');
  }

  /** Re-rank a list of guesses with the statistical reader. */
  private read(key: string, result: RomanResult): RomanResult {
    const scored = new Map(this.reader.read(key).map(([v, w]) => [w, v]));
    const exact = (this.expanded.get(key) || []).map(normaliseUrdu);
    for (const word of exact) {
      const prior = this.reader.prior.get(word);
      if (prior !== undefined && !scored.has(word)) scored.set(word, this.reader.score(key, word) + prior);
    }
    for (const word of exact) if (scored.has(word)) scored.set(word, scored.get(word)! + ATTESTED_BONUS);
    const spelled = () => [this.reader.spell(key)].filter(Boolean);
    if (!scored.size) {
      return { choices: unique([...result.choices, ...spelled()]), automatic: false, source: result.source || 'Phonetic guess' };
    }
    const ranked = Array.from(scored).sort((a, b) => b[1] - a[1] || byCode(a[0], b[0]));
    const best = ranked[0][1];
    const good = ranked.filter((r) => r[1] >= best - 9).slice(0, 6);
    const goodWords = good.map((g) => g[0]);
    if (best < -WORST_PER_LETTER * key.length - 4) {
      // A loose match is probably a name or a foreign word.
      return {
        choices: unique([...spelled(), ...result.choices.slice(0, 3), ...goodWords]),
        automatic: false,
        source: result.choices.length ? result.source : 'Phonetic guess',
      };
    }
    const choices = unique([...goodWords.slice(0, 4), ...result.choices.slice(0, 2), ...goodWords]);
    const floor = good[good.length - 1][1] - 1;
    return {
      choices,
      automatic: false,
      source: result.source.startsWith('Expanded') ? result.source : 'Statistical match',
      confident: true,
      scores: choices.map((w) => scored.get(w) ?? floor),
    };
  }

  /** Readings of one word on its own. */
  lookup(word: string, learned: Learned = {}): RomanResult {
    const key = normaliseRoman(word);
    let result = this.cache.get(key);
    if (!result) {
      result = this.listed(key);
      if (!result.automatic && !own(AMBIGUOUS, key) && !this.inflections.has(key) && /^[a-z']{2,32}$/.test(key)) {
        result = this.read(key.replace(/'/g, ''), result);
      }
      if (this.cache.size >= 4096) this.cache.clear();
      this.cache.set(key, result);
    }
    const mine = own(learned, key);
    if (mine) return { choices: unique([mine, ...result.choices]), automatic: true, source: 'Personal dictionary' };
    return result;
  }

  /** The two nearest words, stopping at punctuation. Roman ones count if reviewed. */
  private neighbours(text: string, learned: Learned, left: boolean): string[] {
    const matches = Array.from((left ? text.slice(-500) : text.slice(0, 500))
      .matchAll(new RegExp(`(${TOKEN})|(${ROMAN})|([^\\s]|[\\r\\n\\u2028\\u2029])`, 'g')));
    if (left) matches.reverse();
    const tokens: string[] = [];
    for (const match of matches) {
      if (match[3]) break;
      let words: string[];
      if (match[1]) words = [normaliseUrdu(match[1])];
      else {
        const key = normaliseRoman(match[2]);
        const choice = own(learned, key) || (own(AMBIGUOUS, key) ? undefined : this.roman.get(key)?.[0]);
        words = choice ? urduWords(normaliseUrdu(choice)) : [];
        if (!words.length) break;
      }
      tokens.push(...(left ? words.reverse() : words));
      if (tokens.length >= 2) break;
    }
    const nearest = tokens.slice(0, 2);
    return left ? nearest.reverse() : nearest;
  }

  /** Readings of a word given the text around it. */
  lookupInContext(word: string, learned: Learned = {}, before = '', after = ''): RomanResult {
    const result = this.lookup(word, learned);
    if (!result.choices.length || result.source === 'Personal dictionary') return result;
    const left = this.neighbours(before, learned, true);
    const right = this.neighbours(after, learned, false);
    if (result.scores && !result.automatic) return this.weigh(result, left, right);

    const key = normaliseRoman(word);
    const last = left[left.length - 1];
    if (own(ALTERNATES, key)) {
      const certain = (choices: string[]): RomanResult => ({ choices, automatic: true, source: 'Context match' });
      if (left.length && (SPEECH.has(last) || THAT_PHRASES.has(left.slice(-2).join(' ')))) return certain(['کہ', 'کے']);
      if (left.length && PRONOUNS.has(last)) return certain(KE);
      const rank = this.context.rank(KE, left, right);
      if (rank.strongTwoSided || rank.strongLeft) return certain(rank.choices);
      return { choices: rank.choices, automatic: false, source: 'Context suggestion' };
    }
    let choices = result.choices;
    const hint = contextHint(key, left, right);
    if (hint && choices.includes(hint)) return { choices: unique([hint, ...choices]), automatic: false, source: 'Context suggestion' };
    if (key === 'naye' && NE_PRONOUNS.has(last)) choices = ['نے', 'نئے'];
    if (result.automatic) return { ...result, choices };
    const rank = this.context.rank(choices, left, right);
    if (!rank.observed) return { choices, automatic: false, source: result.source };
    const supported = urduWords(rank.choices[0]).every((w) => this.known(w));
    const exact = result.source === 'Expanded dictionary';
    const automatic = supported && ((exact && rank.strongLeft) || ((exact || Boolean(own(AMBIGUOUS, key))) && rank.strongTwoSided));
    return { choices: rank.choices, automatic, source: automatic ? 'Context match' : 'Context suggestion' };
  }

  /** Combine spelling evidence with the neighbouring Urdu words. */
  private weigh(result: RomanResult, left: string[], right: string[]): RomanResult {
    const fit = (word: string) => {
      let total = 0;
      if (left.length) {
        total += Math.log1p(this.context.count(left[left.length - 1], word));
        if (left.length > 1) total += Math.log1p(this.context.count(...left, word));
      }
      if (right.length) total += Math.log1p(this.context.count(word, right[0]));
      return total;
    };
    const ranked = result.choices.map((word, i) => ({ word, score: result.scores![i], fit: fit(word) }));
    if (!ranked.some((r) => r.fit)) return result;
    ranked.sort((a, b) => b.score + CONTEXT_WEIGHT * b.fit - (a.score + CONTEXT_WEIGHT * a.fit));
    return {
      choices: ranked.map((r) => r.word),
      automatic: false,
      source: ranked[0].word === result.choices[0] ? result.source : 'Context suggestion',
      confident: true,
      scores: ranked.map((r) => r.score),
    };
  }

  /** Should this reading replace the word without asking? */
  commits(word: string, result: RomanResult): boolean {
    if (!result.choices.length) return false;
    if (result.automatic) return true;
    if (word.length > 1 && word === word.toUpperCase()) return false;
    return Boolean(result.confident) || isContextSensitive(word) || result.source === 'Inflection variants';
  }

  /**
   * Words that only read correctly together: assalam o alaikum, barah karam,
   * tareekh-e-pakistan. Returns how much text before the word to replace too.
   */
  phrase(word: string, before: string, learned: Learned = {}): { length: number; value: string } | null {
    if (own(learned, normaliseRoman(word))) return null;
    const text = before.slice(-500) + word;
    const compound = Array.from(text.matchAll(IZAFAT)).find((m) => m.index + m[0].length === text.length);
    if (compound) {
      const value = this.convert(compound[0], learned);
      return value === compound[0] ? null : { length: compound[0].length - word.length, value };
    }
    const reading = phraseReading(word, before);
    return reading && { length: reading[0].length, value: reading[1] };
  }

  /** Convert every Roman word that has a good Urdu reading. */
  convert(source: string, learned: Learned = {}): string {
    const text = plainRoman(source).replace(IZAFAT, (whole, a: string, joint: string, b: string) => {
      const first = this.convert(a, learned);
      const second = this.convert(b, learned);
      if (/^[\x00-\x7f]*$/.test(first) || /^[\x00-\x7f]*$/.test(second)) return whole;
      return joint === 'o' ? `${first} و ${second}` : `${addIzafat(first)} ${second}`;
    });
    let out = '';
    let pos = 0;
    for (const match of text.matchAll(new RegExp(ROMAN, 'g'))) {
      const word = match[0];
      const start = match.index;
      const end = start + word.length;
      out += text.slice(pos, start);
      pos = end;
      const area = text.slice(Math.max(0, start - 12), end + 12);
      if (/[\p{L}\p{N}]$/u.test(text.slice(0, start).slice(-2)) || /^[\p{L}\p{N}]/u.test(text.slice(end, end + 2)) || /:\/\/|@/.test(area)) {
        out += word;
        continue;
      }
      const phrase = own(learned, normaliseRoman(word)) ? null : phraseReading(word, out.slice(-500));
      if (phrase) {
        out = out.slice(0, -phrase[0].length) + phrase[1];
        continue;
      }
      const result = this.lookupInContext(word, learned, out.slice(-500), text.slice(end, end + 500));
      out += this.commits(word, result) ? result.choices[0] : word;
    }
    return out + text.slice(pos);
  }
}
