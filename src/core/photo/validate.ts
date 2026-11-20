// Validación de una edición fotográfica que llega de fuera. Cada número tiene su límite y
// lo desconocido se descarta.
import { NoxaraError } from '../errors';
import { SAFE_ID } from '../ids';
import { assetIdFromRef } from '../document/model';
import { isFilterId } from './filters';
import { isValidQuad } from './geometry';
import {
  ADJUSTMENT_KEYS,
  ADJUSTMENT_RANGES,
  CROP_ASPECTS,
  LEVELS_GAP,
  MAX_STRAIGHTEN,
  MIN_CROP,
  type Adjustments,
  type CropRect,
  type PhotoEdit,
  type PhotoErase,
  type PhotoFilter,
  type PhotoMask,
  type PhotoRetouch,
  type Quad,
} from './types';

type Dict = Record<string, unknown>;

function fail(): never {
  throw new NoxaraError('noxara-damaged');
}

function dict(value: unknown): Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Dict) : fail();
}

function num(value: unknown, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fail();
}

function bool(value: unknown): boolean {
  return typeof value === 'boolean' ? value : fail();
}

/** Margen para el redondeo: un recorte de 0,333333 + 0,666667 puede pasar de 1 por muy poco. */
const EPSILON = 1e-6;

export function crop(value: unknown): CropRect {
  const raw = dict(value);
  const rect = {
    x: num(raw.x, 0, 1),
    y: num(raw.y, 0, 1),
    width: num(raw.width, MIN_CROP - EPSILON, 1),
    height: num(raw.height, MIN_CROP - EPSILON, 1),
  };
  if (rect.x + rect.width > 1 + EPSILON || rect.y + rect.height > 1 + EPSILON) fail();
  return rect;
}

export function adjustments(value: unknown): Adjustments {
  const raw = dict(value);
  const result = {} as Adjustments;
  for (const key of ADJUSTMENT_KEYS) {
    const { min, max } = ADJUSTMENT_RANGES[key];
    result[key] = num(raw[key], min, max);
  }
  if (result.levelsWhite - result.levelsBlack < LEVELS_GAP) fail();
  return result;
}

function quad(value: unknown): Quad | null {
  if (value === null) return null;
  if (!Array.isArray(value) || value.length !== 8) fail();
  const points = value.map((entry) => num(entry, 0, 1)) as Quad;
  return isValidQuad(points) ? points : fail();
}

export function filter(value: unknown): PhotoFilter | null {
  if (value === null) return null;
  const raw = dict(value);
  if (typeof raw.id !== 'string' || !isFilterId(raw.id)) fail();
  return { id: raw.id, amount: num(raw.amount, 0, 100) };
}

function mask(value: unknown): PhotoMask | null {
  if (value === null) return null;
  const raw = dict(value);
  const src = typeof raw.src === 'string' && raw.src.length <= 80 ? raw.src : fail();
  const assetId = assetIdFromRef(src);
  if (!assetId || !SAFE_ID.test(assetId)) fail();
  return { src, inverted: bool(raw.inverted), mode: raw.mode === 'hide' || raw.mode === 'limit' ? raw.mode : fail() };
}

/** Lado mínimo del rectángulo de un parche, en fracción: un píxel de una foto de 100 000 px. */
const MIN_RETOUCH = 1e-5;

function assetSrc(value: unknown): string {
  const src = typeof value === 'string' && value.length <= 80 ? value : fail();
  const assetId = assetIdFromRef(src);
  if (!assetId || !SAFE_ID.test(assetId)) fail();
  return src;
}

/** El parche de la eliminación de objetos: un recurso propio y un rectángulo dentro del original. */
function retouch(value: unknown): PhotoRetouch | null {
  if (value === null) return null;
  const raw = dict(value);
  const area = dict(raw.rect);
  const rect = {
    x: num(area.x, 0, 1),
    y: num(area.y, 0, 1),
    width: num(area.width, MIN_RETOUCH, 1),
    height: num(area.height, MIN_RETOUCH, 1),
  };
  if (rect.x + rect.width > 1 + EPSILON || rect.y + rect.height > 1 + EPSILON) fail();
  // Desde el esquema 6 el formato es obligatorio: la migración pone 1 a los anteriores.
  const format = raw.format === 1 || raw.format === 2 ? raw.format : fail();
  return { src: assetSrc(raw.src), rect, format };
}

/** La capa de lo borrado: solo un recurso propio (esquema 9). */
function erase(value: unknown): PhotoErase | null {
  if (value === null) return null;
  const raw = dict(value);
  return { src: assetSrc(raw.src) };
}

/** `undefined` y `null` valen lo mismo: sin edición. */
export function parsePhotoEdit(value: unknown): PhotoEdit | null {
  if (value === undefined || value === null) return null;
  const raw = dict(value);
  const turns = num(raw.quarterTurns, 0, 3);
  if (!Number.isInteger(turns)) fail();
  const aspect = CROP_ASPECTS.includes(raw.aspect as PhotoEdit['aspect']) ? (raw.aspect as PhotoEdit['aspect']) : fail();
  return {
    crop: crop(raw.crop),
    aspect,
    quarterTurns: turns,
    straighten: num(raw.straighten, -MAX_STRAIGHTEN, MAX_STRAIGHTEN),
    flipX: bool(raw.flipX),
    flipY: bool(raw.flipY),
    perspective: quad(raw.perspective),
    adjust: adjustments(raw.adjust),
    filter: filter(raw.filter),
    mask: mask(raw.mask),
    // Desde el esquema 5 el campo es obligatorio: la migración lo pone a `null`.
    retouch: retouch(raw.retouch),
    // Desde el esquema 9 el campo es obligatorio: la migración lo pone a `null`.
    erase: erase(raw.erase),
  };
}
