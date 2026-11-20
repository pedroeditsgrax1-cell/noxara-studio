import { describe, expect, it } from 'vitest';
import { combineFilter, FILTER_IDS, FILTERS } from './filters';
import { flipEdit, rotateEdit } from './geometry';
import { blurSigma, processImage, resultSize, type GrayImage, type RGBAImage } from './pipeline';
import { toneCurve } from './tones';
import { neutralAdjustments, neutralEdit, type Adjustments, type PhotoEdit } from './types';

/** Imagen de prueba con píxeles distintos y conocidos. */
function sample(width = 6, height = 4): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      data[i] = 20 + x * 35;
      data[i + 1] = 30 + y * 50;
      data[i + 2] = (x * 17 + y * 29) % 256;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

function pixel(image: RGBAImage, x: number, y: number): number[] {
  const i = (y * image.width + x) * 4;
  return [...image.data.slice(i, i + 4)];
}

function withAdjust(adjust: Partial<Adjustments>): PhotoEdit {
  return { ...neutralEdit(), adjust: { ...neutralAdjustments(), ...adjust } };
}

describe('ajustes de luz y color', () => {
  it('una edición neutra devuelve los mismos píxeles', () => {
    const source = sample();
    expect(processImage(source, null, neutralEdit()).data).toEqual(source.data);
  });

  it('brillo, contraste, exposición, saturación y tono en 0 son la identidad', () => {
    const source = sample();
    const zero = withAdjust({ brightness: 0, contrast: 0, exposure: 0, saturation: 0, hue: 0, temperature: 0 });
    expect(processImage(source, null, zero).data).toEqual(source.data);
    for (let i = 0; i <= 255; i += 1) expect(Math.round(toneCurve(i / 255, neutralAdjustments()) * 255)).toBe(i);
  });

  it('saturación −100 deja cada píxel en gris', () => {
    const result = processImage(sample(), null, withAdjust({ saturation: -100 }));
    for (let i = 0; i < result.data.length; i += 4) {
      expect(Math.abs((result.data[i] as number) - (result.data[i + 1] as number))).toBeLessThanOrEqual(1);
      expect(Math.abs((result.data[i + 1] as number) - (result.data[i + 2] as number))).toBeLessThanOrEqual(1);
    }
  });

  it('contraste −100 deja todo en gris medio', () => {
    const result = processImage(sample(), null, withAdjust({ contrast: -100 }));
    for (let i = 0; i < result.data.length; i += 4) expect(result.data[i]).toBe(128);
  });

  it('el brillo positivo aclara los medios sin mover el negro ni el blanco', () => {
    const adjust = { ...neutralAdjustments(), brightness: 100 };
    expect(toneCurve(0, adjust)).toBe(0);
    expect(toneCurve(1, adjust)).toBe(1);
    expect(toneCurve(0.5, adjust)).toBeCloseTo(0.75);
  });

  it('la exposición +50 duplica la luz lineal', () => {
    const adjust = { ...neutralAdjustments(), exposure: 50 };
    // 0,5 en sRGB es 0,214 lineal; el doble, 0,428, vuelve a sRGB como 0,686.
    expect(toneCurve(0.5, adjust)).toBeCloseTo(0.686, 2);
  });

  it('los niveles llevan el negro y el blanco elegidos a 0 y 255', () => {
    const adjust = { ...neutralAdjustments(), levelsBlack: 50, levelsWhite: 200 };
    expect(toneCurve(50 / 255, adjust)).toBe(0);
    expect(toneCurve(200 / 255, adjust)).toBe(1);
    expect(toneCurve(125 / 255, adjust)).toBeCloseTo(0.5);
  });

  it('la temperatura cálida sube el rojo y baja el azul', () => {
    const grey: RGBAImage = { width: 1, height: 1, data: new Uint8ClampedArray([128, 128, 128, 255]) };
    const [r, g, b] = pixel(processImage(grey, null, withAdjust({ temperature: 100 })), 0, 0);
    expect(r).toBeGreaterThan(128);
    expect(g).toBe(128);
    expect(b).toBeLessThan(128);
  });

  it('luces y sombras no mueven el negro ni el blanco puros', () => {
    const image: RGBAImage = { width: 2, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]) };
    const result = processImage(image, null, withAdjust({ shadows: 100, highlights: -100 }));
    expect([...result.data]).toEqual([0, 0, 0, 255, 255, 255, 255, 255]);
  });

  it('desenfocar un color plano no lo cambia y el desenfoque escala con el tamaño', () => {
    const flat: RGBAImage = { width: 20, height: 10, data: new Uint8ClampedArray(20 * 10 * 4).fill(90) };
    for (let i = 3; i < flat.data.length; i += 4) flat.data[i] = 255;
    expect(processImage(flat, null, withAdjust({ blur: 100 })).data).toEqual(flat.data);
    expect(blurSigma(50, { width: 4000, height: 3000 })).toBe(2 * blurSigma(50, { width: 2000, height: 1500 }));
  });

  it('la nitidez realza un borde', () => {
    const edge: RGBAImage = { width: 8, height: 1, data: new Uint8ClampedArray(32) };
    for (let x = 0; x < 8; x += 1) edge.data.set(x < 4 ? [80, 80, 80, 255] : [160, 160, 160, 255], x * 4);
    const result = processImage(edge, null, withAdjust({ sharpen: 100 }));
    expect(pixel(result, 3, 0)[0]).toBeLessThan(80);
    expect(pixel(result, 4, 0)[0]).toBeGreaterThan(160);
  });

  it('la viñeta oscurece las esquinas y respeta el centro', () => {
    const flat: RGBAImage = { width: 21, height: 21, data: new Uint8ClampedArray(21 * 21 * 4).fill(200) };
    const result = processImage(flat, null, withAdjust({ vignette: -100 }));
    expect(pixel(result, 10, 10)[0]).toBe(200);
    expect(pixel(result, 0, 0)[0]).toBeLessThan(60);
  });
});

describe('geometría', () => {
  it('voltear dos veces deja la imagen igual, píxel a píxel', () => {
    const source = sample();
    const once = processImage(source, null, flipEdit(neutralEdit(), 'x'));
    expect(pixel(once, 0, 0)).toEqual(pixel(source, 5, 0));
    expect(processImage(once, null, flipEdit(neutralEdit(), 'x')).data).toEqual(source.data);
    const vertical = processImage(source, null, flipEdit(neutralEdit(), 'y'));
    expect(pixel(vertical, 2, 0)).toEqual(pixel(source, 2, 3));
    expect(flipEdit(flipEdit(neutralEdit(), 'x'), 'x')).toEqual(neutralEdit());
  });

  it('girar 90° cambia ancho por alto y cuatro giros vuelven al inicio', () => {
    const source = sample();
    const turned = processImage(source, null, rotateEdit(neutralEdit(), 1));
    expect([turned.width, turned.height]).toEqual([4, 6]);
    // La esquina de abajo a la izquierda pasa arriba a la izquierda.
    expect(pixel(turned, 0, 0)).toEqual(pixel(source, 0, 3));
    let edit = neutralEdit();
    for (let i = 0; i < 4; i += 1) edit = rotateEdit(edit, 1);
    expect(processImage(source, null, edit).data).toEqual(source.data);
    expect(rotateEdit(rotateEdit(neutralEdit(), 1), -1)).toEqual(neutralEdit());
  });

  it('el recorte devuelve exactamente esa parte', () => {
    const source = sample(8, 8);
    const crop = { ...neutralEdit(), crop: { x: 0.25, y: 0.5, width: 0.5, height: 0.25 } };
    const result = processImage(source, null, crop);
    expect([result.width, result.height]).toEqual([4, 2]);
    for (let y = 0; y < 2; y += 1) {
      for (let x = 0; x < 4; x += 1) expect(pixel(result, x, y)).toEqual(pixel(source, x + 2, y + 4));
    }
  });

  it('girar con un recorte gira también el recorte', () => {
    const source = sample(8, 8);
    const crop = { ...neutralEdit(), crop: { x: 0, y: 0, width: 0.5, height: 0.25 } };
    const direct = processImage(source, null, crop);
    const turned = processImage(source, null, rotateEdit(crop, 1));
    expect([turned.width, turned.height]).toEqual([direct.height, direct.width]);
    expect(pixel(turned, direct.height - 1, 0)).toEqual(pixel(direct, 0, 0));
  });

  it('la perspectiva lleva el cuadrilátero al rectángulo completo', () => {
    const source = sample(8, 8);
    // La mitad izquierda como cuadrilátero: el resultado es esa mitad estirada al doble.
    const half = { ...neutralEdit(), perspective: [0, 0, 0.5, 0, 0.5, 1, 0, 1] as PhotoEdit['perspective'] };
    const result = processImage(source, null, half);
    expect([result.width, result.height]).toEqual([8, 8]);
    expect(pixel(result, 0, 0)).toEqual(pixel(source, 0, 0));
    // El último píxel cae entre las columnas 3 y 4 del original: se interpola entre ellas.
    const red = pixel(result, 7, 7)[0] as number;
    expect(red).toBeGreaterThan(pixel(source, 3, 7)[0] as number);
    expect(red).toBeLessThan(pixel(source, 4, 7)[0] as number);
    const full = { ...neutralEdit(), perspective: [0, 0, 1, 0, 1, 1, 0, 1] as PhotoEdit['perspective'] };
    expect(processImage(source, null, full).data).toEqual(source.data);
  });

  it('al enderezar no quedan esquinas vacías', () => {
    const result = processImage(sample(40, 30), null, { ...neutralEdit(), straighten: 12 });
    for (let i = 3; i < result.data.length; i += 4) expect(result.data[i]).toBe(255);
  });

  it('el tamaño se limita al lado pedido y conserva la proporción', () => {
    expect(resultSize({ width: 4000, height: 3000 }, neutralEdit(), 'final', 2048)).toEqual({ width: 2048, height: 1536 });
    const edit = { ...neutralEdit(), crop: { x: 0, y: 0, width: 0.5, height: 1 } };
    expect(resultSize({ width: 4000, height: 3000 }, edit, 'crop')).toEqual({ width: 4000, height: 3000 });
  });
});

describe('máscara', () => {
  const mask: GrayImage = { width: 2, height: 1, data: new Uint8Array([255, 0]) };
  const source = (): RGBAImage => {
    const image: RGBAImage = { width: 2, height: 1, data: new Uint8ClampedArray([100, 100, 100, 255, 100, 100, 100, 255]) };
    return image;
  };
  const masked = (mode: 'hide' | 'limit', inverted = false): PhotoEdit => ({
    ...withAdjust({ brightness: 100 }),
    mask: { src: 'asset:m', inverted, mode },
  });

  it('oculta lo pintado', () => {
    const result = processImage(source(), mask, masked('hide'));
    expect(pixel(result, 0, 0)[3]).toBe(0);
    expect(pixel(result, 1, 0)[3]).toBe(255);
  });

  it('invertida oculta lo no pintado', () => {
    const result = processImage(source(), mask, masked('hide', true));
    expect(pixel(result, 0, 0)[3]).toBe(255);
    expect(pixel(result, 1, 0)[3]).toBe(0);
  });

  it('limita los ajustes a la zona pintada', () => {
    const result = processImage(source(), mask, masked('limit'));
    expect(pixel(result, 0, 0)[0]).toBeGreaterThan(100);
    expect(pixel(result, 1, 0)).toEqual([100, 100, 100, 255]);
  });

  it('la máscara sigue al contenido al voltear', () => {
    const result = processImage(source(), mask, flipEdit(masked('hide'), 'x'));
    expect(pixel(result, 0, 0)[3]).toBe(255);
    expect(pixel(result, 1, 0)[3]).toBe(0);
  });

  it('con la vista de máscara se tiñe lo pintado en vez de ocultarlo', () => {
    const result = processImage(source(), mask, masked('hide'), { overlay: [255, 0, 0] });
    expect(pixel(result, 0, 0)[3]).toBe(255);
    expect(pixel(result, 0, 0)[0]).toBeGreaterThan(pixel(result, 0, 0)[1] as number);
  });

  it('sin tonos se compara solo la geometría, sin máscara', () => {
    const result = processImage(source(), mask, masked('hide'), { tones: false });
    expect(pixel(result, 0, 0)).toEqual([100, 100, 100, 255]);
  });
});

describe('filtros', () => {
  it('cada filtro usa solo ajustes conocidos y cambia la imagen', () => {
    for (const id of FILTER_IDS) {
      const result = processImage(sample(), null, { ...neutralEdit(), filter: { id, amount: 100 } });
      expect(result.data, id).not.toEqual(sample().data);
      expect(Object.keys(FILTERS[id].adjust).every((key) => key in neutralAdjustments())).toBe(true);
    }
  });

  it('la intensidad escala la receta y 0 no hace nada', () => {
    const half = combineFilter(neutralAdjustments(), { id: 'ambar', amount: 50 });
    expect(half.adjust.temperature).toBe(22.5);
    expect(processImage(sample(), null, { ...neutralEdit(), filter: { id: 'ambar', amount: 0 } }).data).toEqual(sample().data);
  });

  it('un filtro en blanco y negro deja grises', () => {
    const result = processImage(sample(), null, { ...neutralEdit(), filter: { id: 'obsidiana', amount: 100 } });
    for (let i = 0; i < result.data.length; i += 4) expect(Math.abs((result.data[i] as number) - (result.data[i + 2] as number))).toBeLessThanOrEqual(1);
  });
});
