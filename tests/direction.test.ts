import { detectDirection, analyzeDirection, firstStrongDirection } from '../src/lib/direction';

describe('direction detection', () => {
  it('detects RTL from Arabic', () => {
    expect(detectDirection('مرحبا')).toBe('rtl');
  });

  it('detects RTL from Urdu', () => {
    expect(detectDirection('میں')).toBe('rtl');
  });

  it('defaults to LTR for Latin', () => {
    expect(detectDirection('Hello world')).toBe('ltr');
  });

  it('uses first strong for tie', () => {
    expect(detectDirection('Hello مرحبا')).toBe('ltr');
    expect(detectDirection('مرحبا Hello')).toBe('rtl');
  });

  it('analyzeDirection returns stats', () => {
    const r = analyzeDirection('مرحبا Hello');
    expect(r.rtl).toBeGreaterThan(0);
    expect(r.ltr).toBeGreaterThan(0);
    expect(['ltr', 'rtl']).toContain(r.direction);
  });

  it('firstStrongDirection', () => {
    expect(firstStrongDirection('123 مرحبا')).toBe('rtl');
    expect(firstStrongDirection('123 hello')).toBe('ltr');
    expect(firstStrongDirection('123')).toBeNull();
  });
});
