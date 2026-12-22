import {
  transliterateText,
  bestTransliteration,
  transliterateWord,
  toLatin,
  hasArabicScript,
  stripDiacritics,
  hasDiacritics,
} from '../src/lib/transliterate';

describe('English -> Urdu transliteration', () => {
  it('converts "Mein" to "میں"', () => {
    expect(bestTransliteration('Mein', 'urdu')).toBe('میں');
  });

  it('converts "aap kaise hain" to Urdu script', () => {
    expect(transliterateText('aap kaise hain', 'urdu')).toContain('آپ');
    expect(transliterateText('aap kaise hain', 'urdu')).toContain('ہیں');
  });

  it('handles common words', () => {
    expect(bestTransliteration('salam', 'urdu')).toBe('سلام');
    expect(bestTransliteration('kitab', 'urdu')).toBe('کتاب');
    expect(bestTransliteration('shukriya', 'urdu')).toBe('شکریہ');
  });

  it('preserves non-Latin text and punctuation', () => {
    const out = transliterateText('Hello سلام!', 'urdu');
    // Latin words get transliterated; existing Arabic script is preserved.
    expect(out).toContain('!');
    expect(out).toContain('سلام');
    expect(out).not.toBe('Hello سلام!');
  });

  it('returns candidates ranked', () => {
    const c = transliterateWord('mein', 'urdu', {}, 5);
    expect(c.length).toBeGreaterThan(0);
    expect(c[0]).toBe('میں');
  });
});

describe('English -> Arabic transliteration', () => {
  it('converts "salam" to Arabic', () => {
    expect(bestTransliteration('salam', 'arabic')).toBe('سلام');
  });

  it('converts "allah"', () => {
    expect(bestTransliteration('allah', 'arabic')).toBe('الله');
  });
});

describe('English -> Hebrew transliteration', () => {
  it('converts "shalom"', () => {
    expect(bestTransliteration('shalom', 'hebrew')).toBe('שלום');
  });

  it('converts "toda"', () => {
    expect(bestTransliteration('toda', 'hebrew')).toBe('תודה');
  });
});

describe('toLatin (reverse)', () => {
  it('maps known Urdu words back to Roman', () => {
    expect(toLatin('سلام')).toContain('salam');
  });
});

describe('script detection and diacritics', () => {
  it('detects Arabic script', () => {
    expect(hasArabicScript('مرحبا')).toBe(true);
    expect(hasArabicScript('hello')).toBe(false);
  });

  it('strips diacritics', () => {
    expect(stripDiacritics('مُحَمَّد')).toBe('محمد');
  });

  it('detects diacritics', () => {
    expect(hasDiacritics('مُحَمَّد')).toBe(true);
    expect(hasDiacritics('محمد')).toBe(false);
  });
});

describe('frequency-ranked Urdu lexicon', () => {
  it('picks the common spelling for khamosh', () => {
    expect(bestTransliteration('khamosh', 'urdu')).toBe('خاموش');
    expect(bestTransliteration('khamoshi', 'urdu')).toBe('خاموشی');
  });

  it('fixes other previously-wrong words', () => {
    expect(bestTransliteration('safed', 'urdu')).toBe('سفید');
    expect(bestTransliteration('kaala', 'urdu')).toBe('کالا');
    expect(bestTransliteration('baccha', 'urdu')).toBe('بچہ');
    expect(bestTransliteration('kaccha', 'urdu')).toBe('کچا');
    expect(bestTransliteration('jaana', 'urdu')).toBe('جانا');
    expect(bestTransliteration('akela', 'urdu')).toBe('اکیلا');
  });

  it('offers multiple candidates where the spelling is ambiguous', () => {
    expect(transliterateWord('khamosh', 'urdu', {}, 5)).toEqual(
      expect.arrayContaining(['خاموش', 'خموش']),
    );
  });

  it('never leaves bare Latin letters in a rule output', () => {
    for (const w of ['baccha', 'cricket', 'box', 'exam', 'action']) {
      const out = transliterateWord(w, 'urdu', {}, 5).join(' ');
      expect(out).not.toMatch(/[A-Za-z]/);
    }
  });

  it('a learned correction becomes the top candidate', () => {
    const learned = { khamosh: 'خموش' };
    expect(transliterateWord('khamosh', 'urdu', learned, 5)[0]).toBe('خموش');
    expect(bestTransliteration('khamosh', 'urdu', learned)).toBe('خموش');
  });

  it('transliterates the reported sentence correctly', () => {
    const out = transliterateText(
      'wo shaam bhi ajeeb thi, sab hi khamosh the. koi kuch nahi keh raha tha, shayad main akela hi bolta ja raha tha',
      'urdu',
    );
    expect(out).toContain('خاموش');
    expect(out).toContain('اکیلا');
    expect(out).not.toContain('کھمش');
  });
});
