// Vigila que nadie vuelva a meter colores sueltos en la interfaz.
import { describe, expect, it } from 'vitest';
import css from '../styles/global.css?raw';
import html from '../../index.html?raw';
import { BOOT_KEY } from './apply';
import { THEMES, getTheme, tokenVariable } from './themes';

const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

/** Aquí los colores son contenido del diseño, no interfaz, o son la definición de los temas. */
const CONTENT_FILES = [
  /^\/src\/theme\//,
  /\.test\.tsx?$/,
  /^\/src\/test\//,
  /^\/src\/features\/templates\/designs-/,
  /^\/src\/core\/preview\/svg\.ts$/,
  /^\/src\/core\/document\/create\.ts$/,
  /^\/src\/core\/document\/defaults\.ts$/,
  /^\/src\/core\/document\/text-effects\.ts$/,
  /^\/src\/core\/elements\//,
  /^\/src\/core\/svg\/sanitize\.ts$/,
  // Virados de los filtros de foto: son color de la imagen, no de la interfaz.
  /^\/src\/core\/photo\/filters\.ts$/,
  // Píxeles de la máscara (blanco pintado, negro libre): son la imagen, no la interfaz.
  /^\/src\/features\/photo\/mask-painter\.ts$/,
  // Color de relleno inicial al ajustar una ampliación (Etapa 6): es contenido de la imagen.
  /^\/src\/core\/upscale\/plan\.ts$/,
  /^\/src\/editor-engine\/stage-canvas\.ts$/,
  // Negro de la proyección alrededor de las diapositivas (Etapa 8): es lo proyectado, no el tema.
  /^\/src\/core\/present\/stage\.ts$/,
  /^\/src\/features\/editor\/panels\/BackgroundFields\.tsx$/,
  // Papel del JPG por omisión (Etapa 10): es el color de la imagen exportada, no de la interfaz.
  /^\/src\/core\/export\/image\.ts$/,
  // Verde del croma y colores de los subtítulos (mejora, bloque 2): son contenido del video.
  /^\/src\/core\/video\/(?:look|subtitles)\.ts$/,
  /^\/src\/core\/video\/[a-z-]+\.test\.ts$/,
  // Colores fijos de la marca para los archivos del logo de public/marca (mejora, bloque 3). En la
  // interfaz el logo usa los tokens (brand/Marks.tsx).
  /^\/src\/brand\/logo\.ts$/,
  // Mejora, bloque 5: colores de los estilos de subtítulo y títulos animados (contenido del video) y
  // los del kit de marca de la persona (blanco y casi negro de respaldo para que un texto se lea).
  /^\/src\/core\/video\/text-presets\.ts$/,
  /^\/src\/core\/brand\/kit\.ts$/,
  // Versión 1.2.2: colores iniciales del código QR, de los fondos libres, de los mockups y de tablas y gráficas (contenido del diseño).
  /^\/src\/core\/(?:qr|backgrounds|mockups|data)\//,
  // Versión 1.2.3: papel blanco de Excel y Word (es el documento) y sus colores rápidos.
  /^\/src\/core\/office\//,
  // Versión 1.2.3: línea de corte gris y colores del catálogo (contenido impreso o compartido).
  /^\/src\/core\/orders\//,
  // Página de la clave familiar: la manda el servidor de Vercel antes de la app, sin los temas.
  /^\/src\/familia\/puerta\.ts$/,
];

const COLOR_LITERAL = /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i;
const LEGACY_CLASS = /\b(?:bg|text|border|ring|outline|from|via|to|fill|stroke|divide|accent|placeholder)(?:-[trblxy])?-(?:black|white|ink|violet|violet-light|violet-deep|violet-night|lavender)\b/;

function themeBlock(): string {
  const match = /@theme static \{([\s\S]*?)\n\}/.exec(css);
  if (!match?.[1]) throw new Error('No se encontró el bloque @theme');
  return match[1];
}

describe('colores de la interfaz', () => {
  it('ningún archivo de interfaz escribe un color a mano', () => {
    const offenders = Object.entries(SOURCES)
      .filter(([file]) => !CONTENT_FILES.some((pattern) => pattern.test(file)))
      .filter(([, source]) => COLOR_LITERAL.test(source))
      .map(([file]) => file);
    expect(offenders).toEqual([]);
  });

  it('el motor solo conserva literal el papel bajo la página', () => {
    const lines = (SOURCES['/src/editor-engine/stage-canvas.ts'] ?? '').split('\n').filter((line) => COLOR_LITERAL.test(line));
    expect(lines).toEqual(["export const PAGE_UNDERLAY = '#FFFFFF';"]);
  });

  it('no queda ninguna clase con nombre de color', () => {
    const offenders = Object.entries(SOURCES)
      .filter(([file]) => !file.endsWith('guard.test.ts'))
      .filter(([, source]) => LEGACY_CLASS.test(source))
      .map(([file]) => file);
    expect(offenders).toEqual([]);
  });

  it('en el CSS los colores solo existen como tokens', () => {
    const outside = css.replace(themeBlock(), '');
    expect(outside).not.toMatch(COLOR_LITERAL);
    expect(outside).not.toMatch(/--color-(?:violet|lavender|black|white|ink)\b/);
  });

  it('todo token usado en el CSS existe en los temas', () => {
    const known = new Set(Object.keys(getTheme('noxara').tokens).map(tokenVariable));
    const used = new Set([...css.matchAll(/var\((--color-[a-z-]+)\)/g)].map((match) => match[1] as string));
    expect(used.size).toBeGreaterThan(20);
    expect([...used].filter((token) => !known.has(token))).toEqual([]);
  });

  it('el CSS y el tema NOXARA dicen lo mismo', () => {
    const block = themeBlock().toLowerCase();
    for (const [token, value] of Object.entries(getTheme('noxara').tokens)) {
      expect(block, token).toContain(`${tokenVariable(token)}: ${value.toLowerCase()};`);
    }
  });
});

describe('arranque', () => {
  it('el script de index.html lee la misma clave que escribe la app', () => {
    expect(html).toContain(`localStorage.getItem('${BOOT_KEY}')`);
  });

  it('el fondo inicial de index.html es el de NOXARA', () => {
    expect(html).toContain(`background: ${getTheme('noxara').tokens.ground};`);
    expect(html).toContain(`content="${getTheme('noxara').tokens.ground}"`);
  });

  it('el script valida los colores de todos los temas', () => {
    const format = /\/\^#\[0-9a-f\]\{6\}\$\/i/;
    expect(html).toMatch(format);
    for (const theme of THEMES) expect(theme.tokens.ground).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
