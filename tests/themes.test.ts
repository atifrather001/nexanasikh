import { getTheme, THEMES, buildPalette, DEFAULT_THEME_ID } from '../src/lib/themes';

describe('themes', () => {
  it('has requested themes', () => {
    const ids = THEMES.map((t) => t.id);
    expect(ids).toContain('olive');
    expect(ids).toContain('sea-green');
    expect(ids).toContain('sea-blue');
    expect(ids).toContain('mustard');
  });

  it('builds dark and light palettes', () => {
    const dark = buildPalette('olive', 'dark');
    const light = buildPalette('olive', 'light');
    expect(dark['--bg']).toBeDefined();
    expect(light['--bg']).toBeDefined();
    expect(dark['--accent']).toBe('#93A65E');
  });

  it('default theme is olive', () => {
    expect(DEFAULT_THEME_ID).toBe('olive');
    expect(getTheme('unknown').id).toBe('olive');
  });
});
