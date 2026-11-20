// Edición fotográfica no destructiva: solo parámetros. El archivo original nunca cambia;
// lienzo, PNG y miniatura aplican estos números al pintar.

/** Ajustes de luz, color y detalle. Todos valen 0 en neutro salvo `levelsWhite` (255). */
export interface Adjustments {
  exposure: number;
  brightness: number;
  contrast: number;
  highlights: number;
  shadows: number;
  levelsBlack: number;
  levelsWhite: number;
  levelsMid: number;
  fade: number;
  temperature: number;
  tint: number;
  hue: number;
  saturation: number;
  vibrance: number;
  blur: number;
  sharpen: number;
  vignette: number;
}

export type AdjustmentKey = keyof Adjustments;

export interface AdjustmentRange {
  min: number;
  max: number;
  neutral: number;
}

export const ADJUSTMENT_RANGES: Record<AdjustmentKey, AdjustmentRange> = {
  exposure: { min: -100, max: 100, neutral: 0 },
  brightness: { min: -100, max: 100, neutral: 0 },
  contrast: { min: -100, max: 100, neutral: 0 },
  highlights: { min: -100, max: 100, neutral: 0 },
  shadows: { min: -100, max: 100, neutral: 0 },
  levelsBlack: { min: 0, max: 250, neutral: 0 },
  levelsWhite: { min: 5, max: 255, neutral: 255 },
  levelsMid: { min: -100, max: 100, neutral: 0 },
  fade: { min: 0, max: 100, neutral: 0 },
  temperature: { min: -100, max: 100, neutral: 0 },
  tint: { min: -100, max: 100, neutral: 0 },
  hue: { min: -180, max: 180, neutral: 0 },
  saturation: { min: -100, max: 100, neutral: 0 },
  vibrance: { min: -100, max: 100, neutral: 0 },
  blur: { min: 0, max: 100, neutral: 0 },
  sharpen: { min: 0, max: 100, neutral: 0 },
  vignette: { min: -100, max: 100, neutral: 0 },
};

export const ADJUSTMENT_KEYS = Object.keys(ADJUSTMENT_RANGES) as AdjustmentKey[];

/** El blanco de los niveles siempre queda por encima del negro con este margen. */
export const LEVELS_GAP = 5;

/** Rectángulo en fracciones (0 a 1) de la imagen ya girada y con su perspectiva corregida. */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const CROP_ASPECTS = ['free', 'original', '1:1', '4:5', '5:4', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16'] as const;
export type CropAspect = (typeof CROP_ASPECTS)[number];

/** Lado mínimo de un recorte, en fracción. */
export const MIN_CROP = 0.02;
export const MAX_STRAIGHTEN = 45;

/**
 * Cuatro esquinas, en fracciones de la imagen girada: arriba izquierda, arriba derecha,
 * abajo derecha y abajo izquierda. Ese cuadrilátero pasa a ser el rectángulo completo.
 */
export type Quad = [number, number, number, number, number, number, number, number];

export const FULL_QUAD: Quad = [0, 0, 1, 0, 1, 1, 0, 1];

export type MaskMode = 'hide' | 'limit';

/**
 * Máscara pintada. Su imagen es un recurso propio (PNG en grises, blanco = pintado) en el
 * espacio del archivo original: sigue al contenido al recortar o girar.
 * `hide` oculta lo pintado; `limit` aplica los ajustes solo ahí.
 */
export interface PhotoMask {
  src: string;
  inverted: boolean;
  mode: MaskMode;
}

/**
 * Cómo está guardado el PNG del parche.
 * - 1 (esquemas 5 y anteriores): color opaco; su alfa dice dónde se aplica. La transparencia
 *   del original se conserva tal cual (por eso lo eliminado sobre algo transparente quedaba
 *   como silueta). Se sigue leyendo igual para que lo guardado se vea igual.
 * - 2 (esquema 6): dos mitades apiladas del mismo tamaño. Arriba, el píxel reconstruido con su
 *   alfa real (puede ser transparente); abajo, en grises, dónde se aplica (blanco = aquí).
 *   Así «este píxel ahora es transparente» y «este píxel no cambia» son cosas distintas.
 */
export type RetouchFormat = 1 | 2;

/** El formato que escriben las eliminaciones nuevas. */
export const RETOUCH_FORMAT: RetouchFormat = 2;

/**
 * Eliminación de objetos (Etapa 5). La parte reconstruida es un recurso propio (PNG, ver
 * `RetouchFormat`) que se pone encima del original, en su espacio, antes de todo lo demás. El
 * original nunca cambia; recorte, ajustes y máscara van encima.
 */
export interface PhotoRetouch {
  src: string;
  /** Dónde va el parche, en fracciones del archivo original. */
  rect: CropRect;
  format: RetouchFormat;
}

/**
 * Borrador (mejora, bloque 1; esquema 9). Capa propia de lo borrado: un PNG en grises (blanco =
 * borrado) en el espacio del archivo original, como la máscara, pero aparte de ella. Se aplica al
 * final y solo baja el alfa: así conviven la máscara (ocultar o limitar ajustes), «Quitar fondo»
 * (que escribe la máscara) y «Eliminar objetos» (el parche, que va antes de todo).
 */
export interface PhotoErase {
  src: string;
}

export interface PhotoFilter {
  id: string;
  /** De 0 a 100. */
  amount: number;
}

export interface PhotoEdit {
  crop: CropRect;
  aspect: CropAspect;
  /** Giros de 90° en el sentido de las agujas del reloj. */
  quarterTurns: number;
  /** Grados para enderezar, de −45 a 45. La imagen se amplía lo justo para no dejar huecos. */
  straighten: number;
  flipX: boolean;
  flipY: boolean;
  perspective: Quad | null;
  adjust: Adjustments;
  filter: PhotoFilter | null;
  mask: PhotoMask | null;
  /** Objetos eliminados. Se aplica primero, sobre el original. */
  retouch: PhotoRetouch | null;
  /** Lo borrado con el Borrador. Se aplica al final: solo hace transparente. */
  erase: PhotoErase | null;
}

/** Los documentos en memoria anteriores al esquema 5 pueden no traer el campo. */
export function retouchOf(edit: PhotoEdit | null | undefined): PhotoRetouch | null {
  return edit?.retouch ?? null;
}

/** Los documentos en memoria anteriores al esquema 9 pueden no traer el campo. */
export function eraseOf(edit: PhotoEdit | null | undefined): PhotoErase | null {
  return edit?.erase ?? null;
}

/** Formato de un parche; uno en memoria sin el campo (anterior al esquema 6) es el 1. */
export function retouchFormat(retouch: Pick<PhotoRetouch, 'format'> | null | undefined): RetouchFormat {
  return retouch?.format === 2 ? 2 : 1;
}

export function neutralAdjustments(): Adjustments {
  const result = {} as Adjustments;
  for (const key of ADJUSTMENT_KEYS) result[key] = ADJUSTMENT_RANGES[key].neutral;
  return result;
}

export const FULL_CROP: CropRect = { x: 0, y: 0, width: 1, height: 1 };

export function neutralEdit(): PhotoEdit {
  return {
    crop: { ...FULL_CROP },
    aspect: 'free',
    quarterTurns: 0,
    straighten: 0,
    flipX: false,
    flipY: false,
    perspective: null,
    adjust: neutralAdjustments(),
    filter: null,
    mask: null,
    retouch: null,
    erase: null,
  };
}

export function isFullCrop(crop: CropRect): boolean {
  return crop.x === 0 && crop.y === 0 && crop.width === 1 && crop.height === 1;
}

export function hasGeometry(edit: PhotoEdit): boolean {
  return (
    !isFullCrop(edit.crop) ||
    edit.quarterTurns !== 0 ||
    edit.straighten !== 0 ||
    edit.flipX ||
    edit.flipY ||
    edit.perspective !== null
  );
}

export function hasTones(adjust: Adjustments): boolean {
  return ADJUSTMENT_KEYS.some((key) => adjust[key] !== ADJUSTMENT_RANGES[key].neutral);
}

/** Una edición que no cambia nada se guarda como `null`. */
export function isNeutralEdit(edit: PhotoEdit | null | undefined): boolean {
  if (!edit) return true;
  return (
    !hasGeometry(edit) &&
    !hasTones(edit.adjust) &&
    (edit.filter === null || edit.filter.amount === 0) &&
    edit.mask === null &&
    retouchOf(edit) === null &&
    eraseOf(edit) === null
  );
}

/** Lo que de verdad se pinta: `null` si no hay nada que hacer. */
export function effectiveEdit(edit: PhotoEdit | null | undefined): PhotoEdit | null {
  return edit && !isNeutralEdit(edit) ? edit : null;
}
