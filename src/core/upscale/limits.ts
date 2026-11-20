// Límites seguros de «Mejorar y ampliar», qué impide procesar y cuánto se espera que cueste.
// Los límites protegen la memoria de un equipo modesto: un resultado de 32 MP ocupa 128 MB solo
// en píxeles, y en el camino hay varias copias (lectura, resultado, PNG). Ver CONSTRUCCION.md.
import { aiRegion } from './ai-plan';
import { baseSize, planFor, targetSize, needsFit, effectiveScale, type AiQuality, type Size, type UpscalePlan, type UpscaleSettings } from './plan';
import { processedPixels } from './tiles';

export const UPSCALE_LIMITS = {
  /** Lado máximo del resultado. */
  maxSide: 16_384,
  /** Píxeles máximos del resultado: 32 MP (8192 × 4096). 1024 × 1024 a 4x son 16,8 MP. */
  maxOutputPixels: 33_554_432,
  /** Original más grande que se acepta leer entero. */
  maxSourcePixels: 40_000_000,
  /** Factor del modelo que se descarga. */
  modelScale: 4,
  /** La salida del modelo (zona × 16) tampoco puede pasar de 32 MP: zona de 2 MP como máximo. */
  aiMaxRegionPixels: 33_554_432 / 16,
  /** A partir de aquí se avisa y se pide confirmar antes de procesar. */
  memoryWarnBytes: 384 * 1024 * 1024,
  /** Con 4 GB de memoria o menos (si el navegador lo dice), el aviso sale antes. */
  lowMemoryWarnBytes: 192 * 1024 * 1024,
} as const;

/** Teselas del modelo: «alta» ve más contexto y solapa más (algo más lenta, menos riesgo de costuras). */
export const AI_TILES: Record<AiQuality, { tile: number; overlap: number }> = {
  standard: { tile: 128, overlap: 16 },
  high: { tile: 192, overlap: 32 },
};

/** Los lados de cada tesela deben ser múltiplos de la ventana del modelo (8). */
export const AI_MULTIPLE = 8;

/** Memoria fija del modelo en uso: pesos leídos, sesión y búferes del motor (aproximado). */
const AI_RUNTIME_BYTES = 256 * 1024 * 1024;

export type UpscaleIssue = 'invalid' | 'fit' | 'side' | 'pixels' | 'source' | 'ai-reduce' | 'ai-size' | 'same';

/** Lo que impide procesar, en orden de importancia. Vacío: se puede. */
export function upscaleIssues(source: Size, settings: UpscaleSettings): UpscaleIssue[] {
  const issues: UpscaleIssue[] = [];
  if (source.width * source.height > UPSCALE_LIMITS.maxSourcePixels) issues.push('source');
  // Todo se mide sobre la zona recortada (la imagen entera si no hay recorte).
  const base = baseSize(source, settings);
  const target = targetSize(base, settings.size);
  if (!Number.isFinite(target.width) || !Number.isFinite(target.height) || target.width < 1 || target.height < 1) return [...issues, 'invalid'];
  if (target.width > UPSCALE_LIMITS.maxSide || target.height > UPSCALE_LIMITS.maxSide) issues.push('side');
  if (target.width * target.height > UPSCALE_LIMITS.maxOutputPixels) issues.push('pixels');
  if (needsFit(source, settings) && settings.fit === null) issues.push('fit');
  const plan = planFor(source, settings);
  // 1x (o las mismas medidas) sin recorte devolvería la misma imagen. Con IA no: es restaurar
  // (el modelo limpia ruido y artefactos y su salida vuelve al tamaño original; Etapa 7).
  if (settings.method !== 'ai' && plan && plan.crop === null && plan.place === null && plan.width === source.width && plan.height === source.height) issues.push('same');
  if (settings.method === 'ai' && plan) {
    if (effectiveScale(plan) < 1) issues.push('ai-reduce');
    const region = aiRegion(base, plan);
    if (region.width * region.height > UPSCALE_LIMITS.aiMaxRegionPixels) issues.push('ai-size');
  }
  return issues;
}

/** Memoria estimada en bytes durante el proceso (picos de copias simultáneas). */
export function estimateMemory(source: Size, plan: UpscalePlan, settings: UpscaleSettings): number {
  const sourcePx = source.width * source.height;
  const outPx = plan.width * plan.height;
  // Lectura del original (dos copias), resultado, lienzo de codificación, sus píxeles y el PNG.
  let bytes = sourcePx * 8 + outPx * 12 + outPx * 2 + 16 * 1024 * 1024;
  // La copia de la zona recortada.
  if (plan.crop) bytes += plan.crop.width * plan.crop.height * 4;
  if (plan.place) bytes += plan.place.width * plan.place.height * 4;
  if (settings.method === 'ai') {
    const region = aiRegion(baseSize(source, settings), plan);
    const scale = UPSCALE_LIMITS.modelScale;
    const { tile } = AI_TILES[settings.aiQuality];
    const modelOut = region.width * region.height * scale * scale * 4;
    const band = region.width * scale * 16 * Math.min(region.height, tile + tile) * scale;
    bytes += modelOut + band + AI_RUNTIME_BYTES;
  }
  return bytes;
}

/**
 * Nanosegundos por píxel del resultado, medidos en la versión compilada con Brave en un
 * Intel Core i5-8500T (ver CONSTRUCCION.md). En un equipo más lento serán más.
 */
const TRADITIONAL_NS: Record<Exclude<UpscaleSettings['method'], 'ai'>, number> = {
  nearest: 6,
  bilinear: 30,
  bicubic: 45,
  lanczos: 60,
};
/** Codificar el PNG del resultado, por píxel. */
const PNG_NS = 35;
/** Leer el original, por píxel. */
const DECODE_NS = 12;

/**
 * Milisegundos por píxel que procesa el modelo, medidos con este modelo en Brave sobre una
 * gráfica integrada Intel UHD 630 (WebGPU) y con un hilo de WebAssembly en el mismo equipo.
 * Una gráfica dedicada suele ser bastante más rápida.
 */
export const AI_MS_PER_PIXEL = { webgpu: 0.65, wasm: 2.7 } as const;
export type AiBackendGuess = keyof typeof AI_MS_PER_PIXEL;

export function estimateSeconds(source: Size, plan: UpscalePlan, settings: UpscaleSettings, backend: AiBackendGuess): number {
  const outPx = plan.width * plan.height;
  const base = (source.width * source.height * DECODE_NS + outPx * PNG_NS) / 1e9;
  if (settings.method !== 'ai') return base + (outPx * TRADITIONAL_NS[settings.method]) / 1e9;
  const region = aiRegion(baseSize(source, settings), plan);
  const { tile, overlap } = AI_TILES[settings.aiQuality];
  const pixels = processedPixels(region.width, region.height, tile, overlap, 8);
  // Lo que el modelo procesa, más el remuestreo final a la medida exacta.
  return base + (pixels * AI_MS_PER_PIXEL[backend]) / 1000 + (outPx * TRADITIONAL_NS.lanczos * 2) / 1e9;
}

/** Si conviene avisar antes de procesar por la memoria. */
export function memoryRisk(bytes: number, deviceMemoryGb?: number): boolean {
  const limit = deviceMemoryGb !== undefined && deviceMemoryGb <= 4 ? UPSCALE_LIMITS.lowMemoryWarnBytes : UPSCALE_LIMITS.memoryWarnBytes;
  return bytes > limit;
}
