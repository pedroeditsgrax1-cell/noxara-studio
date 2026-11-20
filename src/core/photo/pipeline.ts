// Aplica una edición a unos píxeles. Sin DOM: corre en un Worker, en las pruebas y, si no
// hay Worker, en el hilo principal. Lienzo, PNG y miniatura pasan por aquí.
import { gaussianBlur } from './blur';
import { combineFilter } from './filters';
import { createMapper, outputSize, type Size } from './geometry';
import { applyVignette, colorStage, curveIsIdentity, toneTable, vignetteWeight } from './tones';
import { FULL_CROP, hasGeometry, hasTones, type PhotoEdit } from './types';

export interface RGBAImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Máscara en grises: 255 es pintado. */
export interface GrayImage {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Qué parte de la cadena se ve: las herramientas muestran la imagen antes de su paso. */
export type PhotoView = 'final' | 'crop' | 'perspective' | 'retouch';

export interface ProcessOptions {
  /** Lado mayor del resultado. */
  maxSide?: number;
  view?: PhotoView;
  /** `false`: solo geometría, sin luz, color, filtro ni máscara (para comparar). */
  tones?: boolean;
  /** Pinta lo enmascarado de este color en vez de ocultarlo (solo en la vista de edición). */
  overlay?: [number, number, number] | null;
  /**
   * Capa de lo borrado (`edit.erase`) ya leída, en grises (255 = borrado), en el espacio del
   * original. Se aplica al final, con la luz y el color (no en las vistas de comparar).
   */
  eraseMap?: GrayImage | null;
}

/** Multiplica el alfa por lo que no está borrado. Sigue a la geometría como la máscara. */
function applyErase(current: Uint8ClampedArray, erase: GrayImage, geometry: PhotoEdit, source: Size, out: Size): void {
  const map = createMapper(geometry, source, out);
  const kx = erase.width / source.width;
  const ky = erase.height / source.height;
  for (let py = 0; py < out.height; py += 1) {
    for (let px = 0; px < out.width; px += 1) {
      const i = (py * out.width + px) * 4 + 3;
      if ((current[i] as number) === 0) continue;
      const [sx, sy] = map(px + 0.5, py + 0.5);
      const amount = sampleGray(erase, sx * kx, sy * ky) / 255;
      if (amount > 0) current[i] = (current[i] as number) * (1 - amount);
    }
  }
}

/** La edición que corresponde a cada vista de herramienta. */
export function viewEdit(edit: PhotoEdit, view: PhotoView): PhotoEdit {
  if (view === 'crop') return { ...edit, crop: { ...FULL_CROP } };
  if (view === 'perspective') return { ...edit, crop: { ...FULL_CROP }, perspective: null };
  // Eliminar objetos es el primer paso: se ve el original entero, sin giros ni recorte.
  if (view === 'retouch') {
    return { ...edit, crop: { ...FULL_CROP }, perspective: null, quarterTurns: 0, straighten: 0, flipX: false, flipY: false };
  }
  return edit;
}

/** Tamaño del resultado de una vista, limitado a `maxSide`. */
export function resultSize(source: Size, edit: PhotoEdit, view: PhotoView, maxSide?: number): Size {
  const size = outputSize(source, viewEdit(edit, view));
  if (!maxSide) return size;
  const scale = Math.min(1, maxSide / Math.max(size.width, size.height));
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

/** Desenfoque proporcional al tamaño: se ve igual en la vista previa y en el PNG. */
export function blurSigma(amount: number, size: Size): number {
  return (amount / 100) * 0.025 * Math.max(size.width, size.height);
}

export function sharpenSigma(size: Size): number {
  return Math.max(0.6, 0.0012 * Math.max(size.width, size.height));
}

function sampleGray(mask: GrayImage, x: number, y: number): number {
  const fx = Math.min(mask.width - 1, Math.max(0, x - 0.5));
  const fy = Math.min(mask.height - 1, Math.max(0, y - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(mask.width - 1, x0 + 1);
  const y1 = Math.min(mask.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const d = mask.data;
  const top = (d[y0 * mask.width + x0] as number) * (1 - tx) + (d[y0 * mask.width + x1] as number) * tx;
  const bottom = (d[y1 * mask.width + x0] as number) * (1 - tx) + (d[y1 * mask.width + x1] as number) * tx;
  return top * (1 - ty) + bottom * ty;
}

/** Remuestrea con interpolación bilineal. Fuera del original queda transparente. */
function resample(source: RGBAImage, mask: GrayImage | null, edit: PhotoEdit, out: Size, maskOut: Uint8Array | null): Uint8ClampedArray {
  const result = new Uint8ClampedArray(out.width * out.height * 4);
  const map = createMapper(edit, source, out);
  const { width: W, height: H, data: src } = source;
  const maskScaleX = mask ? mask.width / W : 0;
  const maskScaleY = mask ? mask.height / H : 0;
  for (let py = 0; py < out.height; py += 1) {
    for (let px = 0; px < out.width; px += 1) {
      const [sx, sy] = map(px + 0.5, py + 0.5);
      const index = (py * out.width + px) * 4;
      if (mask && maskOut) maskOut[py * out.width + px] = sampleGray(mask, sx * maskScaleX, sy * maskScaleY);
      if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
      const fx = Math.min(W - 1, Math.max(0, sx - 0.5));
      const fy = Math.min(H - 1, Math.max(0, sy - 0.5));
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const x1 = Math.min(W - 1, x0 + 1);
      const y1 = Math.min(H - 1, y0 + 1);
      const tx = fx - x0;
      const ty = fy - y0;
      const a = (y0 * W + x0) * 4;
      const b = (y0 * W + x1) * 4;
      const c = (y1 * W + x0) * 4;
      const d = (y1 * W + x1) * 4;
      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;
      // Interpolación con alfa premultiplicado: un borde transparente no se oscurece.
      const aa = (src[a + 3] as number) * w00;
      const ab = (src[b + 3] as number) * w10;
      const ac = (src[c + 3] as number) * w01;
      const ad = (src[d + 3] as number) * w11;
      const alpha = aa + ab + ac + ad;
      if (alpha <= 0) continue;
      for (let ch = 0; ch < 3; ch += 1) {
        result[index + ch] =
          ((src[a + ch] as number) * aa + (src[b + ch] as number) * ab + (src[c + ch] as number) * ac + (src[d + ch] as number) * ad) / alpha;
      }
      result[index + 3] = alpha;
    }
  }
  return result;
}

/** Copia reescalada sin geometría, para cuando la vista es más chica que el original. */
function scaleCopy(source: RGBAImage, mask: GrayImage | null, out: Size, maskOut: Uint8Array | null): Uint8ClampedArray {
  const same = out.width === source.width && out.height === source.height;
  return same && !mask ? new Uint8ClampedArray(source.data) : resample(source, mask, noGeometry, out, maskOut);
}

const noGeometry: PhotoEdit = {
  crop: { ...FULL_CROP },
  aspect: 'free',
  quarterTurns: 0,
  straighten: 0,
  flipX: false,
  flipY: false,
  perspective: null,
  adjust: {} as PhotoEdit['adjust'],
  filter: null,
  mask: null,
  retouch: null,
  erase: null,
};

/** Pasos del proceso. Entre paso y paso se puede informar del avance o cancelar. */
function* steps(
  source: RGBAImage,
  mask: GrayImage | null,
  edit: PhotoEdit,
  options: ProcessOptions,
  output: { image: RGBAImage | null },
): Generator<number, void, void> {
  const view = options.view ?? 'final';
  const tones = options.tones !== false;
  const geometry = viewEdit(edit, view);
  const out = resultSize(source, edit, view, options.maxSide);
  const useMask = tones && edit.mask !== null && mask !== null;
  const maskOut = useMask ? new Uint8Array(out.width * out.height) : null;
  const data = hasGeometry(geometry)
    ? resample(source, useMask ? mask : null, geometry, out, maskOut)
    : scaleCopy(source, useMask ? mask : null, out, maskOut);
  yield 0.35;

  if (!tones) {
    output.image = { width: out.width, height: out.height, data };
    return;
  }

  const { adjust, tone } = combineFilter(edit.adjust, edit.filter);
  const limit = useMask && edit.mask?.mode === 'limit';
  const before = limit ? new Uint8ClampedArray(data) : null;

  if (hasTones(adjust) || tone) {
    const table = curveIsIdentity(adjust) ? null : toneTable(adjust);
    const color = colorStage(adjust, tone ?? null);
    const rgb: [number, number, number] = [0, 0, 0];
    if (table || color) {
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const r = data[i] as number;
        const g = data[i + 1] as number;
        const b = data[i + 2] as number;
        rgb[0] = table ? (table[r] as number) : r / 255;
        rgb[1] = table ? (table[g] as number) : g / 255;
        rgb[2] = table ? (table[b] as number) : b / 255;
        if (color) color(rgb);
        data[i] = rgb[0] * 255;
        data[i + 1] = rgb[1] * 255;
        data[i + 2] = rgb[2] * 255;
      }
    }
  }
  yield 0.55;

  let current = data;
  if (adjust.blur > 0) {
    current = gaussianBlur(current, out.width, out.height, blurSigma(adjust.blur, out));
    yield 0.7;
  }
  if (adjust.sharpen > 0) {
    const soft = gaussianBlur(current, out.width, out.height, sharpenSigma(out));
    const amount = (adjust.sharpen / 100) * 1.5;
    for (let i = 0; i < current.length; i += 4) {
      for (let ch = 0; ch < 3; ch += 1) {
        const v = current[i + ch] as number;
        current[i + ch] = v + amount * (v - (soft[i + ch] as number));
      }
    }
    yield 0.85;
  }
  if (adjust.vignette !== 0) {
    const amount = adjust.vignette / 100;
    for (let py = 0; py < out.height; py += 1) {
      for (let px = 0; px < out.width; px += 1) {
        const weight = vignetteWeight((px + 0.5) / out.width, (py + 0.5) / out.height);
        if (weight === 0) continue;
        const i = (py * out.width + px) * 4;
        for (let ch = 0; ch < 3; ch += 1) current[i + ch] = applyVignette((current[i + ch] as number) / 255, amount, weight) * 255;
      }
    }
  }

  if (useMask && maskOut && edit.mask) {
    const { inverted, mode } = edit.mask;
    const overlay = options.overlay ?? null;
    for (let p = 0; p < maskOut.length; p += 1) {
      const raw = (maskOut[p] as number) / 255;
      const m = inverted ? 1 - raw : raw;
      if (m === 0 && mode !== 'limit') continue;
      const i = p * 4;
      if (mode === 'limit' && before) {
        for (let ch = 0; ch < 4; ch += 1) {
          const from = before[i + ch] as number;
          current[i + ch] = from + ((current[i + ch] as number) - from) * m;
        }
      } else if (!overlay) {
        current[i + 3] = (current[i + 3] as number) * (1 - m);
      }
      if (overlay) {
        const k = 0.55 * m;
        current[i] = (current[i] as number) + (overlay[0] - (current[i] as number)) * k;
        current[i + 1] = (current[i + 1] as number) + (overlay[1] - (current[i + 1] as number)) * k;
        current[i + 2] = (current[i + 2] as number) + (overlay[2] - (current[i + 2] as number)) * k;
      }
    }
  }
  if (edit.erase && options.eraseMap) applyErase(current, options.eraseMap, geometry, source, out);
  yield 1;
  output.image = { width: out.width, height: out.height, data: current };
}

/** Versión directa, para pruebas y miniaturas. */
export function processImage(source: RGBAImage, mask: GrayImage | null, edit: PhotoEdit, options: ProcessOptions = {}): RGBAImage {
  const output: { image: RGBAImage | null } = { image: null };
  for (const _ of steps(source, mask, edit, options, output)) void _;
  return output.image as RGBAImage;
}

export class ProcessCancelled extends Error {
  constructor() {
    super('cancelado');
    this.name = 'ProcessCancelled';
  }
}

/** Versión por pasos: cede el turno entre paso y paso para atender una cancelación. */
export async function processImageAsync(
  source: RGBAImage,
  mask: GrayImage | null,
  edit: PhotoEdit,
  options: ProcessOptions,
  hooks: { onProgress?: (value: number) => void; isCancelled?: () => boolean; pause?: () => Promise<void> } = {},
): Promise<RGBAImage> {
  const output: { image: RGBAImage | null } = { image: null };
  for (const progress of steps(source, mask, edit, options, output)) {
    hooks.onProgress?.(progress);
    if (hooks.pause) await hooks.pause();
    if (hooks.isCancelled?.()) throw new ProcessCancelled();
  }
  return output.image as RGBAImage;
}
