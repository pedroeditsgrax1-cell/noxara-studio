import { describe, expect, it } from 'vitest';
import { FONT_CATALOG } from './catalog';
import { GOOGLE_FONTS, googleCssUrl } from './google';

describe('más fuentes (versión 1.2.2)', () => {
  it('suma más de 100 fuentes que se descargan, sin repetir familias', () => {
    expect(GOOGLE_FONTS.length).toBeGreaterThanOrEqual(100);
    const families = FONT_CATALOG.map((font) => font.family);
    expect(new Set(families).size).toBe(families.length);
    expect(GOOGLE_FONTS.every((font) => font.remote && typeof font.load === 'function')).toBe(true);
  });

  it('pide a Google Fonts solo los pesos que existen', () => {
    expect(googleCssUrl('Open Sans', '400;600')).toBe('https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600&display=swap');
    expect(googleCssUrl('Bangers', '400')).toBe('https://fonts.googleapis.com/css2?family=Bangers&display=swap');
  });
});
