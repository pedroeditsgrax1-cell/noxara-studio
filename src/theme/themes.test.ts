import { describe, expect, it } from 'vitest';
import { contrast, composite, luminance, mix, parseHex, withAlpha } from './color';
import { EDGE_MIN, TEXT_MIN, TEXT_MIN_HIGH_CONTRAST, themePairs } from './pairs';
import { stageColors } from './stage-colors';
import { DEFAULT_THEME_ID, THEME_IDS, THEMES, getTheme, isThemeId, tokenVariable } from './themes';

describe('cálculo de color', () => {
  it('da los valores conocidos de WCAG', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#7C3AED', '#FFFFFF')).toBeCloseTo(5.7, 1);
    expect(luminance('#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('mezcla y compone como lo hace el navegador', () => {
    expect(mix('#000000', '#7C3AED', 0.32)).toBe('#28134C');
    expect(mix('#000000', '#7C3AED', 0.16)).toBe('#140926');
    expect(composite('#FFFFFF80', '#000000')).toBe('#808080');
    expect(withAlpha('#7C3AED', 0.5)).toBe('rgba(124, 58, 237, 0.5)');
  });

  it('rechaza un color mal escrito', () => {
    expect(() => parseHex('morado')).toThrow();
  });
});

describe('definición de los temas', () => {
  it('tiene los 22 temas de la ficha, en su orden y con su tipo', () => {
    expect(THEMES.map((theme) => [theme.name, theme.kind])).toEqual([
      ['NOXARA', 'dark'],
      ['Grafito', 'dark'],
      ['Cielo', 'light'],
      ['Vintage', 'dark'],
      ['Bosque', 'dark'],
      ['Océano', 'dark'],
      ['Atardecer', 'dark'],
      ['Vino', 'dark'],
      ['Papel', 'light'],
      ['Menta', 'light'],
      ['Rosa', 'light'],
      ['Alto contraste', 'dark'],
      ['Abismo', 'dark'],
      ['Eclipse', 'dark'],
      ['Medianoche', 'dark'],
      ['Obsidiana', 'dark'],
      ['Brasa', 'dark'],
      ['Café', 'dark'],
      ['Moca profesional', 'light'],
      ['Madera vintage', 'light'],
      ['Malva', 'dark'],
      ['Lavanda', 'light'],
    ]);
    expect(THEMES.map((theme) => theme.id)).toEqual([...THEME_IDS]);
  });

  it('NOXARA conserva los 9 colores de la ficha', () => {
    const { tokens } = getTheme('noxara');
    expect(tokens).toMatchObject({
      ground: '#000000',
      raised: '#111111',
      surface: '#181818',
      accent: '#7C3AED',
      highlight: '#A78BFA',
      soft: '#DDD6FE',
      content: '#FFFFFF',
      muted: '#A1A1AA',
      line: '#292929',
    });
    // Sus superficies teñidas siguen siendo el morado mezclado con negro.
    expect(tokens.tintStrong).toBe(mix('#000000', '#7C3AED', 0.32));
    expect(tokens.tint).toBe(mix('#000000', '#7C3AED', 0.16));
  });

  it('todos los temas definen todos los tokens con colores válidos', () => {
    const keys = Object.keys(getTheme('noxara').tokens).sort();
    for (const theme of THEMES) {
      expect(Object.keys(theme.tokens).sort()).toEqual(keys);
      for (const value of Object.values(theme.tokens)) expect(() => parseHex(value)).not.toThrow();
    }
  });

  it('el tipo declarado corresponde con la luz real del fondo', () => {
    for (const theme of THEMES) {
      expect(luminance(theme.tokens.ground) > 0.5, theme.id).toBe(theme.kind === 'light');
    }
  });

  it('ningún tema es otro con un cambio de tono: fondo, acento y barras difieren', () => {
    const looks = THEMES.map(({ tokens }) => `${tokens.ground}${tokens.accent}${tokens.railFrom}`);
    expect(new Set(looks).size).toBe(THEMES.length);
    expect(new Set(THEMES.map(({ tokens }) => tokens.accent)).size).toBe(THEMES.length);
  });

  it('un id desconocido cae en NOXARA', () => {
    expect(getTheme('inventado').id).toBe(DEFAULT_THEME_ID);
    expect(getTheme(undefined).id).toBe(DEFAULT_THEME_ID);
    expect(getTheme(42).id).toBe(DEFAULT_THEME_ID);
    expect(isThemeId('cielo')).toBe(true);
    expect(isThemeId('toString')).toBe(false);
  });

  it('nombra las variables CSS con guiones', () => {
    expect(tokenVariable('tintStrong')).toBe('--color-tint-strong');
    expect(tokenVariable('ground')).toBe('--color-ground');
  });
});

describe.each(THEMES.map((theme) => [theme.name, theme] as const))('legibilidad de %s', (_name, theme) => {
  it('cumple todas las parejas reales de color', () => {
    const failing = themePairs(theme)
      .map((pair) => ({ ...pair, ratio: contrast(pair.fg, pair.bg) }))
      .filter(({ ratio, min }) => ratio < min)
      .map(({ name, fg, bg, ratio, min }) => `${name}: ${fg} / ${bg} = ${ratio.toFixed(2)} (mínimo ${min})`);
    expect(failing).toEqual([]);
  });

  it('mantiene los umbrales: nadie los baja para que pase', () => {
    const pairs = themePairs(theme);
    const textMin = theme.id === 'alto-contraste' ? TEXT_MIN_HIGH_CONTRAST : TEXT_MIN;
    expect(pairs.filter((pair) => pair.name.startsWith('texto principal')).every((pair) => pair.min === textMin)).toBe(true);
    expect(pairs.filter((pair) => pair.name.startsWith('texto desactivado')).every((pair) => pair.min === textMin)).toBe(true);
    expect(pairs.filter((pair) => pair.name.startsWith('texto secundario')).every((pair) => pair.min === textMin)).toBe(true);
    expect(pairs.filter((pair) => pair.name.startsWith('foco')).every((pair) => pair.min === EDGE_MIN)).toBe(true);
    expect(pairs.filter((pair) => pair.name.startsWith('borde de control')).every((pair) => pair.min === EDGE_MIN)).toBe(true);
  });

  it('las ayudas del lienzo se distinguen sobre cualquier color de la página', () => {
    const { accent, onAccent } = theme.tokens;
    // Si los dos tonos contrastan entre sí, ningún color de página puede ocultar a los dos.
    expect(contrast(accent, onAccent)).toBeGreaterThanOrEqual(TEXT_MIN);
    const channel = [0, 51, 102, 153, 204, 255];
    for (const r of channel) {
      for (const g of channel) {
        for (const b of channel) {
          const page = `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
          expect(Math.max(contrast(accent, page), contrast(onAccent, page)), page).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  it('el motor recibe el acento y el contratono del tema', () => {
    const colors = stageColors(theme);
    expect(colors.accent).toBe(theme.tokens.accent);
    expect(colors.edge).toBe(theme.tokens.onAccent);
    expect(colors.holeFill).toBe(theme.tokens.surface);
  });
});
