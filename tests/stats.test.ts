import { computeStatistics, countSentences, countWords } from '../src/lib/stats';

describe('statistics', () => {
  it('counts empty text as zero', () => {
    expect(computeStatistics('')).toEqual({
      words: 0,
      characters: 0,
      letters: 0,
      sentences: 0,
      lines: 0,
    });
  });

  it('counts words and sentences', () => {
    const s = computeStatistics('Hello world. How are you?');
    expect(s.words).toBe(5);
    expect(s.sentences).toBe(2);
    expect(s.lines).toBe(1);
  });

  it('counts Arabic-script sentences', () => {
    const s = computeStatistics('آپ کیسے ہیں؟ میں بخیر ہوں.');
    expect(s.sentences).toBeGreaterThanOrEqual(1);
  });

  it('countWords', () => {
    expect(countWords('one two three')).toBe(3);
    expect(countWords('')).toBe(0);
  });
});
