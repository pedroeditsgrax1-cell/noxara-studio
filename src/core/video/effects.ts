// Efectos de video por clip (mejora, bloque 7). Puro. Cada efecto da, en un instante, una parte de
// movimiento (sacudida, zoom de impacto: se suman a la pose del evaluador) y una parte de píxeles
// (destello, falla digital, VHS…: las pinta `fx-pixels.ts` sobre la capa del clip). Lo usa el
// evaluador único (`core/animation/evaluate.ts`), así que la vista previa, la presentación y lo
// exportado coinciden.
import type { ClipEffect, ClipEffectType } from '../document/model';

/** Lo que se pinta sobre los píxeles de un clip en un instante. Medidas en píxeles del documento. */
export interface PixelFx {
  /** Desenfoque (radio). */
  blur: number;
  /** Desenfoque de movimiento horizontal (largo). */
  motionBlur: number;
  /** Separación de los canales rojo y azul (aberración de color). */
  rgb: number;
  /** 0–1. Franjas desplazadas y colores separados que cambian con el tiempo. */
  glitch: number;
  /** 0–1. Líneas de barrido, color corrido, ruido y tono de cinta. */
  vhs: number;
  /** 0–1. Bordes oscurecidos. */
  vignette: number;
  /** 0–1. Grano de película. */
  grain: number;
  /** 0–1. Blanco y negro. */
  bw: number;
  /** 0–1. Hacia el blanco. */
  flash: number;
  /** Brillo suave alrededor de lo claro (ralentí soñado), 0–1. */
  glow: number;
  /** Cambia con el tiempo: hace variar el grano y la falla de forma repetible. */
  seed: number;
  /** Parte de la página que se ve (barridos), en fracciones; `null` es toda. */
  clip: { left: number; top: number; right: number; bottom: number } | null;
}

export const NO_FX: Readonly<PixelFx> = Object.freeze({
  blur: 0,
  motionBlur: 0,
  rgb: 0,
  glitch: 0,
  vhs: 0,
  vignette: 0,
  grain: 0,
  bw: 0,
  flash: 0,
  glow: 0,
  seed: 0,
  clip: null,
});

/** Movimiento que suma un efecto (como la pose del evaluador). */
export interface EffectMotion {
  dx: number;
  dy: number;
  scale: number;
  rotation: number;
}

/** Cuánto dura un efecto recién añadido (ms); `null`: todo el clip. */
export const EFFECT_DEFAULT_MS: Record<ClipEffectType, number | null> = {
  shake: 800,
  impact: 600,
  flash: 400,
  glitch: 1000,
  rgb: null,
  vhs: null,
  'motion-blur': null,
  vignette: null,
  grain: null,
  bw: null,
  slowmo: null,
};

/** Los que solo mueven (no tocan píxeles). */
export const MOTION_EFFECTS: readonly ClipEffectType[] = ['shake', 'impact'];

export function defaultEffect(type: ClipEffectType): ClipEffect {
  return { type, intensity: 60, start: 0, duration: EFFECT_DEFAULT_MS[type] };
}

/** ¿Hay algo que pintar en los píxeles? */
export function hasPixelWork(fx: PixelFx): boolean {
  return fx.blur > 0.05 || fx.motionBlur > 0.05 || fx.rgb > 0.05 || fx.glitch > 0.001 || fx.vhs > 0.001 || fx.vignette > 0.001 || fx.grain > 0.001 || fx.bw > 0.001 || fx.flash > 0.001 || fx.glow > 0.001;
}

export function isEmptyFx(fx: PixelFx): boolean {
  return !hasPixelWork(fx) && fx.clip === null;
}

/** Junta dos estados de píxeles: se suman (con tope) y el recorte se cruza. */
export function mergeFx(a: PixelFx, b: Partial<PixelFx>): PixelFx {
  const clip = a.clip && b.clip
    ? { left: Math.max(a.clip.left, b.clip.left), top: Math.max(a.clip.top, b.clip.top), right: Math.min(a.clip.right, b.clip.right), bottom: Math.min(a.clip.bottom, b.clip.bottom) }
    : (b.clip ?? a.clip);
  const one = (x: number, y: number | undefined) => Math.min(1, x + (y ?? 0));
  return {
    blur: a.blur + (b.blur ?? 0),
    motionBlur: a.motionBlur + (b.motionBlur ?? 0),
    rgb: a.rgb + (b.rgb ?? 0),
    glitch: one(a.glitch, b.glitch),
    vhs: one(a.vhs, b.vhs),
    vignette: one(a.vignette, b.vignette),
    grain: one(a.grain, b.grain),
    bw: one(a.bw, b.bw),
    flash: one(a.flash, b.flash),
    glow: one(a.glow, b.glow),
    seed: b.seed ?? a.seed,
    clip,
  };
}

/** Número pseudoaleatorio repetible en [−1, 1] para un entero y un canal. */
export function hashNoise(n: number, channel = 0): number {
  let x = (Math.imul(n | 0, 0x27d4eb2d) ^ Math.imul(channel + 1, 0x165667b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return (x / 0xffffffff) * 2 - 1;
}

/** Ruido suave (interpolado) en el tiempo: `rate` cambios por segundo. */
function smoothNoise(ms: number, rate: number, channel: number): number {
  const position = (ms / 1000) * rate;
  const index = Math.floor(position);
  const fraction = position - index;
  const k = fraction * fraction * (3 - 2 * fraction);
  return hashNoise(index, channel) * (1 - k) + hashNoise(index + 1, channel) * k;
}

/**
 * Fuerza del efecto en `local` ms desde el inicio del clip (0–1, ya con la intensidad). Los
 * efectos de golpe (impacto, destello, sacudida) llegan rápido y se apagan; los demás se mantienen
 * con bordes de 120 ms para no saltar.
 */
export function effectAmount(effect: ClipEffect, local: number, clipLength: number): number {
  const from = effect.start;
  const length = effect.duration ?? Math.max(0, clipLength - effect.start);
  if (length <= 0 || local < from || local >= from + length) return 0;
  const u = (local - from) / length;
  const k = Math.max(0, Math.min(1, effect.intensity / 100));
  switch (effect.type) {
    case 'impact':
    case 'flash': {
      // Sube en el primer 12 % y baja suave hasta el final.
      const attack = 0.12;
      return k * (u < attack ? u / attack : Math.pow(1 - (u - attack) / (1 - attack), 2));
    }
    case 'shake':
      return k * Math.pow(1 - u, 1.2);
    default: {
      const edge = Math.min(120, length / 4);
      const into = local - from;
      const left = from + length - local;
      return k * Math.min(1, edge > 0 ? into / edge : 1, edge > 0 ? left / edge : 1);
    }
  }
}

export interface EffectContext {
  pageWidth: number;
  pageHeight: number;
  /** Sin movimiento brusco ni destellos fuertes. */
  reducedMotion?: boolean;
}

/** Movimiento y píxeles de los efectos de un clip en `local` ms desde su inicio. */
export function clipEffectsAt(effects: readonly ClipEffect[] | undefined, local: number, clipLength: number, context: EffectContext): { motion: EffectMotion; fx: PixelFx } {
  const motion: EffectMotion = { dx: 0, dy: 0, scale: 1, rotation: 0 };
  let fx: PixelFx = { ...NO_FX };
  if (!effects || effects.length === 0) return { motion, fx };
  const side = Math.min(context.pageWidth, context.pageHeight);
  // El grano y la falla cambian 24 veces por segundo, igual a cualquier velocidad de exportación.
  const seed = Math.floor(local / (1000 / 24));
  effects.forEach((effect, index) => {
    const amount = effectAmount(effect, local, clipLength);
    if (amount <= 0) return;
    switch (effect.type) {
      case 'shake': {
        if (context.reducedMotion) return;
        const reach = side * 0.035 * amount;
        motion.dx += smoothNoise(local, 22, index * 3) * reach;
        motion.dy += smoothNoise(local, 22, index * 3 + 1) * reach;
        motion.rotation += smoothNoise(local, 14, index * 3 + 2) * 2.5 * amount;
        return;
      }
      case 'impact':
        if (context.reducedMotion) return;
        motion.scale *= 1 + 0.28 * amount;
        return;
      case 'flash':
        fx = mergeFx(fx, { flash: context.reducedMotion ? amount * 0.3 : amount * 0.9 });
        return;
      case 'glitch': {
        // A golpes: la mitad de los instantes la falla casi no se ve.
        const burst = context.reducedMotion ? 0.4 : 0.35 + 0.65 * Math.max(0, hashNoise(Math.floor(local / 90), index + 7));
        fx = mergeFx(fx, { glitch: amount * burst, rgb: side * 0.012 * amount * burst, seed });
        return;
      }
      case 'rgb':
        fx = mergeFx(fx, { rgb: side * 0.012 * amount });
        return;
      case 'vhs':
        fx = mergeFx(fx, { vhs: amount, rgb: side * 0.004 * amount, grain: amount * 0.35, seed });
        return;
      case 'motion-blur':
        fx = mergeFx(fx, { motionBlur: side * 0.04 * amount });
        return;
      case 'vignette':
        fx = mergeFx(fx, { vignette: amount });
        return;
      case 'grain':
        fx = mergeFx(fx, { grain: amount, seed });
        return;
      case 'bw':
        fx = mergeFx(fx, { bw: amount });
        return;
      case 'slowmo':
        fx = mergeFx(fx, { blur: side * 0.004 * amount, glow: amount * 0.6 });
        return;
    }
  });
  if (fx.seed === 0) fx.seed = seed;
  return { motion, fx };
}

/** Efectos válidos para guardar (tipo conocido, números en rango, ordenados como llegan). */
export function cleanEffect(effect: ClipEffect): ClipEffect {
  return {
    type: effect.type,
    intensity: Math.round(Math.max(0, Math.min(100, effect.intensity))),
    start: Math.max(0, Math.round(effect.start)),
    duration: effect.duration === null ? null : Math.max(100, Math.round(effect.duration)),
  };
}
