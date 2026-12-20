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
