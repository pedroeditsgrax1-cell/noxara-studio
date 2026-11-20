// Los SVG de public/marca son exactamente lo que genera src/brand/logo.ts (si cambias el logo,
// ejecuta `node scripts/generate-logo.mjs`), sin tipografías y con fondo transparente.
import { describe, expect, it } from 'vitest';
import favicon from '../../public/marca/favicon.svg?raw';
import tile from '../../public/marca/icono-app.svg?raw';
import fullLight from '../../public/marca/noxara-logo-fondo-claro.svg?raw';
import mono from '../../public/marca/noxara-logo-una-tinta.svg?raw';
import full from '../../public/marca/noxara-logo.svg?raw';
import monoSymbol from '../../public/marca/noxara-simbolo-una-tinta.svg?raw';
import symbol from '../../public/marca/noxara-simbolo.svg?raw';
import html from '../../index.html?raw';
import { BRAND_COLORS, LOGO_FILES, NAME_LETTERS, STUDIO_LETTERS, logoSvg, type LogoFileVariant } from './logo';

const FILES: Record<LogoFileVariant, string> = { full, 'full-light': fullLight, symbol, mono, 'mono-symbol': monoSymbol, favicon, tile };

describe('logo vectorial', () => {
  it('cada archivo de public/marca coincide con lo generado', () => {
    for (const variant of Object.keys(LOGO_FILES) as LogoFileVariant[]) expect(FILES[variant], variant).toBe(logoSvg(variant));
  });

  it('no usa texto ni tipografías: todas las letras son trazados', () => {
    for (const text of Object.values(FILES)) expect(text).not.toMatch(/<text|font-family|@font-face|<image/);
    expect(NAME_LETTERS.map((entry) => entry.letter).join('')).toBe('NOXARA');
    expect(STUDIO_LETTERS.map((entry) => entry.letter).join('')).toBe('STUDIO');
  });

  it('el fondo es transparente salvo en el icono de app', () => {
    const withoutMasks = (text: string) => text.replace(/<mask[\s\S]*?<\/mask>/g, '');
    for (const [variant, text] of Object.entries(FILES)) {
      if (variant === 'tile') expect(text).toContain(`fill="${BRAND_COLORS.tile}"`);
      else expect(withoutMasks(text), variant).not.toMatch(/<rect/);
    }
  });

  it('la variante de una tinta usa un solo color', () => {
    for (const text of [mono, monoSymbol]) {
      const colors = new Set([...text.replace(/<mask[\s\S]*?<\/mask>/g, '').matchAll(/(?:fill|stroke)="(#[0-9A-F]{6})"/gi)].map((match) => match[1]));
      expect([...colors]).toEqual([BRAND_COLORS.ink]);
    }
  });

  it('index.html enlaza el icono SVG, su respaldo PNG y el de iOS', () => {
    expect(html).toContain('href="/marca/favicon.svg"');
    expect(html).toContain('href="/marca/favicon-32.png"');
    expect(html).toContain('href="/marca/apple-touch-icon.png"');
  });
});
