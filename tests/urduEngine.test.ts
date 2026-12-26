import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { UrduEngine } from '../src/lib/urduEngine';
import { loadUrduEngine, readPhrase, readWord, transliterateText } from '../src/lib/transliterate';
import fixture from './fixtures/roman-urdu.json';

const folder = path.join(__dirname, '..', 'public', 'language');
const files: Record<string, string> = {};
for (const name of fs.readdirSync(folder)) {
  const data = fs.readFileSync(path.join(folder, name));
  files[name.replace(/\.gz$/, '')] = (name.endsWith('.gz') ? zlib.gunzipSync(data) : data).toString('utf8');
}

describe('Roman Urdu reader', () => {
  let engine: UrduEngine;
  beforeAll(async () => {
    engine = await UrduEngine.load(files as never);
    await loadUrduEngine(files as never);
  }, 30000);

  // The expected text is what NexaPage writes for the same input.
  it('writes the same sentences as NexaPage', () => {
    for (const [roman, urdu] of fixture.sentences) expect(engine.convert(roman), roman).toBe(urdu);
  });

  it('reads the same words as NexaPage', () => {
    const different = fixture.words.filter(([word, first, commit]) => {
      const result = engine.lookup(word as string);
      return result.choices[0] !== first || engine.commits(word as string, result) !== commit;
    });
    expect(different).toEqual([]);
  }, 20000);

  it('uses the words around it', () => {
    expect(readWord('ke', 'urdu', {}, 'میرا خیال ہے ', '').candidates[0]).toBe('کہ');
  });

  it('uses a spelling the person chose before', () => {
    expect(readWord('sher', 'urdu', { sher: 'شعر' }, '', '').candidates[0]).toBe('شعر');
  });

  it('joins set phrases', () => {
    expect(readPhrase('alaikum', 'urdu', {}, 'السلام ')?.value ?? readWord('alaikum', 'urdu', {}, 'السلام ', '').candidates[0]).toContain('علیکم');
  });

  it('leaves code, links and addresses as typed', () => {
    expect(transliterateText('salam `npm install` https://example.com/salam me@salam.com', 'urdu'))
      .toBe('سلام `npm install` https://example.com/salam me@salam.com');
    expect(transliterateText('[kitab](https://example.com/kitab) **salam**', 'urdu')).toBe('[کتاب](https://example.com/kitab) **سلام**');
  });
});
