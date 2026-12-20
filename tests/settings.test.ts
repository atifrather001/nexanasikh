import { mergeSettings, cloneSettings, DEFAULT_SETTINGS } from '../src/lib/settings';

describe('settings merge', () => {
  it('returns defaults for empty input', () => {
    const s = mergeSettings({});
    expect(s).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps unknown keys out and coerces ranges', () => {
    const s = mergeSettings({
      fontSize: 999,
      lineHeight: -5,
      theme: 'mustard',
      appearance: 'light',
      transliteration: { target: 'arabic' as any },
      learnedTransliterations: { urdu: { mein: 'میں' } as any },
    });
    expect(s.theme).toBe('mustard');
    expect(s.appearance).toBe('light');
    expect(s.fontSize).toBe(48);
    expect(s.lineHeight).toBe(1.1);
    expect(s.transliteration.target).toBe('arabic');
    expect(s.learnedTransliterations.urdu.mein).toBe('میں');
    expect(s.learnedTransliterations.urdu['bad!key']).toBeUndefined();
  });

  it('clones deeply', () => {
    const a = cloneSettings(DEFAULT_SETTINGS);
    a.transliteration.enabled = false;
    expect(DEFAULT_SETTINGS.transliteration.enabled).toBe(true);
  });
});
