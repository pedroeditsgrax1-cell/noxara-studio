// Cómo encaja el modelo de superresolución con lo pedido. El modelo amplía por un factor fijo
// (×4 el que ofrece la app): se pasa por él solo la zona que hace falta y después un remuestreo
// de calidad (Lanczos) lleva su salida al tamaño exacto (1,5x, 2x, 3x o medidas propias).
import type { UpscalePlan, Size } from './plan';
import type { Region } from './tiles';

/** Margen alrededor de un recorte: el remuestreo final mira algo más allá del borde. */
const MARGIN = 8;

/** Zona del original que debe pasar por el modelo. */
export function aiRegion(source: Size, plan: UpscalePlan): Region {
  const x0 = Math.max(0, Math.floor(plan.src.x) - MARGIN);
  const y0 = Math.max(0, Math.floor(plan.src.y) - MARGIN);
  const x1 = Math.min(source.width, Math.ceil(plan.src.x + plan.src.width) + MARGIN);
  const y1 = Math.min(source.height, Math.ceil(plan.src.y + plan.src.height) + MARGIN);
  return { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) };
}

/** El mismo plan, pero leyendo de la salida del modelo (zona `region` ampliada `scale` veces). */
export function planOnModelOutput(plan: UpscalePlan, region: Region, scale: number): UpscalePlan {
  return {
    ...plan,
    // La salida del modelo ya es de la zona recortada.
    crop: null,
    src: {
      x: (plan.src.x - region.x) * scale,
      y: (plan.src.y - region.y) * scale,
      width: plan.src.width * scale,
      height: plan.src.height * scale,
    },
  };
}

/** La salida del modelo ya es exactamente el resultado: no hace falta remuestrear. */
export function isExactOutput(plan: UpscalePlan, output: Size): boolean {
  return (
    plan.place === null &&
    plan.src.x === 0 &&
    plan.src.y === 0 &&
    plan.src.width === output.width &&
    plan.src.height === output.height &&
    plan.width === output.width &&
    plan.height === output.height
  );
}
