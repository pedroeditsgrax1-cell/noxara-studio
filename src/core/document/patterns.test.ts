import { describe, expect, it } from 'vitest';
import { PATTERN_IDS, TEXTURE_IDS, isPatternId, isTextureId, patternTile, textureTile } from './patterns';

const PATH_ONLY = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]*$/;

describe('patrones y texturas', () => {
  it.each(PATTERN_IDS)('el patrón %s es una baldosa de trazados', (id) => {
    const tile = patternTile(id);
    expect(tile.size).toBeGreaterThan(0);
    expect(tile.layers.length).toBeGreaterThan(0);
    for (const layer of tile.layers) expect(layer.d).toMatch(PATH_ONLY);
  });

  it.each(TEXTURE_IDS)('la textura %s sale siempre idéntica y no pesa demasiado', (id) => {
    const tile = textureTile(id);
    expect(JSON.stringify(tile)).toBe(JSON.stringify(textureTile(id)));
    // Va dentro de la miniatura: debe seguir siendo ligera.
    expect(tile.layers.reduce((sum, layer) => sum + layer.d.length, 0)).toBeLessThan(40_000);
  });

  it('un id desconocido no rompe el dibujo', () => {
    expect(patternTile('inventado')).toBe(patternTile(PATTERN_IDS[0]));
    expect(textureTile('inventada')).toBe(textureTile(TEXTURE_IDS[0]));
  });

  it('reconoce sus propios ids', () => {
    expect(isPatternId('dots')).toBe(true);
    expect(isPatternId('paper')).toBe(false);
    expect(isTextureId('paper')).toBe(true);
    expect(isTextureId('dots')).toBe(false);
  });
});
