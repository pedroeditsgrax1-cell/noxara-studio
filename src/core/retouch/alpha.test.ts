// Transparencia al eliminar objetos (cambio tras la Etapa 6): lo eliminado sobre algo
// transparente queda transparente, nunca como silueta negra; sobre algo opaco se rellena opaco
// como siempre. Y el modo «Hacer transparente».
import { describe, expect, it } from 'vitest';
import { prepareModelInput, outputToImage } from '../../ai/lama';
import type { RGBAImage } from '../photo/pipeline';
import { classicEngine } from './classic';
import { cropResize, runErase, runRetouch, type FillEngine } from './job';
import { compositePatch, extractLayeredPatch, extractPatch } from './patch';
import { createSelection, featherSelection, fillRect } from './selection';

const W = 160;
const H = 100;

/** PNG sintético: mitad izquierda opaca (cuadros), mitad derecha transparente (guardada como negro, como hace el lienzo). */
function logo(): RGBAImage {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      if (x >= W / 2) continue;
      const on = (Math.floor(x / 6) + Math.floor(y / 6)) % 2 === 0;
      data[i] = on ? 40 : 210;
      data[i + 1] = on ? 140 : 200;
      data[i + 2] = on ? 90 : 120;
      data[i + 3] = 255;
    }
  }
  return { width: W, height: H, data };
}

/** Marca encima: blanca semitransparente sobre lo transparente y opaca sobre lo opaco. */
function withMarks(image: RGBAImage): RGBAImage {
  const data = new Uint8ClampedArray(image.data);
  const paint = (x0: number, y0: number, x1: number, y1: number, alpha: number) => {
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const i = (y * W + x) * 4;
        const under = data[i + 3] as number;
        const out = alpha + under * (1 - alpha / 255);
        for (let ch = 0; ch < 3; ch += 1) data[i + ch] = (255 * alpha + (data[i + ch] as number) * under * (1 - alpha / 255)) / out;
        data[i + 3] = out;
      }
    }
  };
  paint(105, 30, 140, 50, 140); // semitransparente sobre transparente
  paint(110, 60, 130, 80, 255); // opaca sobre transparente
  paint(30, 40, 50, 60, 255); // opaca sobre opaco
  return { width: W, height: H, data };
}

function marksSelection() {
  const selection = createSelection(W, H);
  fillRect(selection, 102, 27, 143, 53, 'add');
  fillRect(selection, 107, 57, 133, 83, 'add');
  fillRect(selection, 27, 37, 53, 63, 'add');
  return selection;
}

function zoneStats(image: RGBAImage, x0: number, y0: number, x1: number, y1: number) {
  let maxAlpha = 0;
  let minAlpha = 255;
  let dark = 0;
  let luminance = 0;
  let count = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * image.width + x) * 4;
      const a = image.data[i + 3] as number;
      maxAlpha = Math.max(maxAlpha, a);
      minAlpha = Math.min(minAlpha, a);
      const lum = ((image.data[i] as number) + (image.data[i + 1] as number) + (image.data[i + 2] as number)) / 3;
      if (a > 8 && lum < 30) dark += 1;
      luminance += lum;
      count += 1;
    }
  }
  return { maxAlpha, minAlpha, dark, meanLuminance: luminance / count };
}

describe('eliminar con transparencia (relleno clásico)', () => {
  it('lo eliminado sobre lo transparente queda transparente y sin negro; sobre lo opaco, relleno opaco', async () => {
    const clean = logo();
    const original = withMarks(clean);
    const out = await runRetouch({ original, previous: null, selection: marksSelection() }, classicEngine);
    expect(out.format).toBe(2);
    const composed = compositePatch(original, out.patch, out.rect, out.format);
    const semi = zoneStats(composed, 105, 30, 140, 50);
    const solid = zoneStats(composed, 110, 60, 130, 80);
    expect(semi.maxAlpha).toBeLessThanOrEqual(2);
    expect(solid.maxAlpha).toBeLessThanOrEqual(2);
    expect(semi.dark + solid.dark).toBe(0);
    const opaque = zoneStats(composed, 30, 40, 50, 60);
    expect(opaque.minAlpha).toBe(255);
    // Lo reconstruido se parece a los cuadros (media ~145), no a negro ni al blanco de la marca.
    expect(opaque.meanLuminance).toBeGreaterThan(90);
    expect(opaque.meanLuminance).toBeLessThan(200);
    // Fuera de la selección no cambia nada.
    for (const [x, y] of [[5, 5], [150, 5], [90, 90], [70, 20]] as const) {
      const i = (y * W + x) * 4;
      expect(Array.from(composed.data.slice(i, i + 4))).toEqual(Array.from(original.data.slice(i, i + 4)));
    }
  });

  it('un objeto opaco cerca no se copia dentro de un hueco rodeado de transparencia (varias resoluciones de selección)', async () => {
    // Logo verde sobre lo transparente, a la derecha de la marca: en lo transparente todos los
    // parches empatan y antes el relleno podía «continuar» el logo dentro del hueco.
    const image = withMarks(logo());
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        if ((x - 150) ** 2 + (y - 85) ** 2 > 81) continue;
        image.data.set([40, 170, 90, 255], (y * W + x) * 4);
      }
    }
    for (const scale of [1, 1.6, 2.56]) {
      const selection = createSelection(Math.round(W * scale), Math.round(H * scale));
      fillRect(selection, 102 * scale, 27 * scale, 143 * scale, 53 * scale, 'add');
      fillRect(selection, 107 * scale, 57 * scale, 133 * scale, 83 * scale, 'add');
      const out = await runRetouch({ original: image, previous: null, selection }, classicEngine);
      const composed = compositePatch(image, out.patch, out.rect, out.format);
      expect(zoneStats(composed, 105, 30, 140, 50).maxAlpha).toBeLessThanOrEqual(2);
      expect(zoneStats(composed, 110, 60, 130, 80).maxAlpha).toBeLessThanOrEqual(2);
    }
  });

  it('el formato antiguo (1) se sigue viendo igual: conserva el alfa del original (la silueta de antes)', () => {
    const original = withMarks(logo());
    const result = new Uint8ClampedArray(original.data);
    for (let y = 60; y < 80; y += 1) for (let x = 110; x < 130; x += 1) result.fill(0, (y * W + x) * 4, (y * W + x) * 4 + 3);
    const legacy = extractPatch(original, { width: W, height: H, data: result }, { x: 100, y: 55, width: 40, height: 30 });
    const composed = compositePatch(original, legacy.patch, legacy.rect, 1);
    const i = (70 * W + 120) * 4;
    expect(composed.data[i + 3]).toBe(255);
    expect(composed.data[i]).toBe(0);
  });

  it('el parche apilado reproduce exacto el resultado (con alfa) a la misma escala y distingue «transparente» de «sin cambios»', () => {
    const original = withMarks(logo());
    const result = new Uint8ClampedArray(original.data);
    // Un píxel pasa a transparente y otro cambia de color; el resto no cambia.
    result.fill(0, (65 * W + 115) * 4, (65 * W + 115) * 4 + 4);
    result[(45 * W + 40) * 4] = 7;
    const { patch, rect, changed } = extractLayeredPatch(original, { width: W, height: H, data: result }, { x: 0, y: 0, width: W, height: H });
    expect(changed).toBe(2);
    // Se ciñe a lo que cambió (con un píxel de margen) y mide el doble de alto.
    expect(patch.height).toBe(2 * Math.round(rect.height * H));
    const composed = compositePatch(original, patch, rect, 2);
    expect(Array.from(composed.data)).toEqual(Array.from(result));
  });

  it('en una foto opaca, el formato 2 da lo mismo que el 1 también a otra escala', async () => {
    const original = { ...logo() };
    const opaque = new Uint8ClampedArray(original.data);
    for (let i = 3; i < opaque.length; i += 4) opaque[i] = 255;
    const photo = { width: W, height: H, data: opaque };
    const out = await runRetouch({ original: photo, previous: null, selection: marksSelection() }, classicEngine);
    const atScale = compositePatch(photo, out.patch, out.rect, 2);
    const legacy = extractPatch(photo, atScale, { x: 0, y: 0, width: W, height: H });
    // Media escala: la misma foto leída a 80 × 50.
    const half = cropResize(photo, { x: 0, y: 0, width: W, height: H }, { width: 80, height: 50 });
    const a = compositePatch(half, out.patch, out.rect, 2);
    const b = compositePatch(half, legacy.patch, legacy.rect, 1);
    let worst = 0;
    for (let i = 0; i < a.data.length; i += 1) worst = Math.max(worst, Math.abs((a.data[i] as number) - (b.data[i] as number)));
    expect(worst).toBeLessThanOrEqual(1);
    for (let i = 3; i < a.data.length; i += 4) expect(a.data[i]).toBe(255);
  });

  it('reducir un borde transparente no lo oscurece (alfa premultiplicado)', () => {
    const image = logo();
    // Columna roja opaca junto a lo transparente: a la mitad, el píxel mezclado sigue rojo.
    for (let y = 0; y < H; y += 1) {
      const i = (y * W + 79) * 4;
      image.data.set([250, 0, 0, 255], i);
    }
    const small = cropResize(image, { x: 76, y: 0, width: 8, height: 4 }, { width: 4, height: 2 });
    const i = 1 * 4;
    expect(small.data[i]).toBeGreaterThanOrEqual(120);
    const j = 2 * 4;
    expect(small.data[j + 3]).toBe(0);
  });
});

describe('IA con transparencia (preparación de LaMa)', () => {
  it('el modelo no ve negro donde es transparente y el alfa del hueco sale de alrededor', () => {
    const crop = withMarks(logo());
    const hole = new Uint8Array(W * H);
    for (let y = 58; y < 82; y += 1) for (let x = 108; x < 132; x += 1) hole[y * W + x] = 1;
    for (let y = 38; y < 62; y += 1) for (let x = 28; x < 52; x += 1) hole[y * W + x] = 1;
    const input = prepareModelInput(crop, hole);
    expect(input.alpha).not.toBeNull();
    // Lo transparente lejos de todo toma el color de lo visible más cercano, no negro.
    const far = (90 * W + 150) * 4;
    const lum = ((input.image.data[far] as number) + (input.image.data[far + 1] as number) + (input.image.data[far + 2] as number)) / 3;
    expect(lum).toBeGreaterThan(60);
    expect(input.image.data[far + 3]).toBe(255);
    // Alfa: el hueco sobre lo transparente queda casi a 0; sobre lo opaco, casi a 255.
    expect(input.alpha![70 * W + 120]).toBeLessThan(40);
    expect(input.alpha![50 * W + 40]).toBeGreaterThan(215);
    // La salida usa ese alfa.
    const plane = W * H;
    const fake = new Float32Array(plane * 3).fill(0.5);
    const pixels = outputToImage(fake, W, H, crop, input.alpha);
    expect(pixels.data[(70 * W + 120) * 4 + 3]).toBe(input.alpha![70 * W + 120]);
  });

  it('una foto opaca pasa tal cual (resultado idéntico al de antes)', () => {
    const data = new Uint8ClampedArray(64 * 4).fill(200);
    for (let i = 3; i < data.length; i += 4) data[i] = 255;
    const crop = { width: 8, height: 8, data };
    const input = prepareModelInput(crop, new Uint8Array(64));
    expect(input.image).toBe(crop);
    expect(input.alpha).toBeNull();
  });

  it('el motor de IA con transparencia deja transparente lo eliminado sobre lo transparente', async () => {
    const original = withMarks(logo());
    // Un «modelo» que pinta todo de gris: el color da igual, lo que importa es el alfa.
    const engine: FillEngine = {
      workSize: (region) => region,
      context: 0.4,
      square: false,
      fill: async (image, hole) => {
        const input = prepareModelInput(image, hole);
        const fake = new Float32Array(image.width * image.height * 3).fill(0.5);
        return outputToImage(fake, image.width, image.height, image, input.alpha);
      },
    };
    const out = await runRetouch({ original, previous: null, selection: marksSelection() }, engine);
    const composed = compositePatch(original, out.patch, out.rect, out.format);
    expect(zoneStats(composed, 112, 62, 128, 78).maxAlpha).toBeLessThan(40);
    expect(zoneStats(composed, 112, 62, 128, 78).dark).toBe(0);
    expect(zoneStats(composed, 32, 42, 48, 58).minAlpha).toBeGreaterThan(215);
  });
});

describe('Hacer transparente', () => {
  it('borra a transparente con el borde suave de la selección y no toca nada más', async () => {
    const image = logo();
    for (let i = 3; i < image.data.length; i += 4) {
      image.data[i] = 255;
    }
    const selection = createSelection(W, H);
    fillRect(selection, 20, 20, 60, 60, 'add');
    featherSelection(selection, 3);
    const out = await runErase({ original: image, previous: null, selection });
    expect(out.format).toBe(2);
    const composed = compositePatch(image, out.patch, out.rect, out.format);
    // Centro: transparente del todo.
    expect(composed.data[(40 * W + 40) * 4 + 3]).toBe(0);
    // Borde: alfa intermedio y el color de la foto (sin oscurecer).
    const edge = (40 * W + 20) * 4;
    const alpha = composed.data[edge + 3] as number;
    expect(alpha).toBeGreaterThan(20);
    expect(alpha).toBeLessThan(235);
    for (let ch = 0; ch < 3; ch += 1) expect(Math.abs((composed.data[edge + ch] as number) - (image.data[edge + ch] as number))).toBeLessThanOrEqual(2);
    // Lejos: igual que el original.
    const far = (80 * W + 120) * 4;
    expect(Array.from(composed.data.slice(far, far + 4))).toEqual(Array.from(image.data.slice(far, far + 4)));
  });

  it('se suma a una eliminación anterior en un solo parche', async () => {
    const original = withMarks(logo());
    const first = await runRetouch({ original, previous: null, selection: marksSelection() }, classicEngine);
    const selection = createSelection(W, H);
    fillRect(selection, 0, 0, 20, 20, 'add');
    const second = await runErase({ original, previous: { patch: first.patch, rect: first.rect, format: first.format }, selection });
    const composed = compositePatch(original, second.patch, second.rect, 2);
    expect(composed.data[(10 * W + 10) * 4 + 3]).toBe(0);
    expect(zoneStats(composed, 110, 60, 130, 80).maxAlpha).toBeLessThanOrEqual(2);
    expect(zoneStats(composed, 30, 40, 50, 60).minAlpha).toBe(255);
  });
});
