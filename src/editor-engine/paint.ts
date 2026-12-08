// Pinta trazados y baldosas sobre un contexto de lienzo. Lo usan el lienzo y la exportación,
// así que lo que se ve es lo que sale en el PNG.
import type { GradientPaint } from '../core/document/model';
import type { Tile } from '../core/document/patterns';
import { gradientLine, gradientRadius, type PaintedPart, type VectorView } from '../core/document/vector';

export function linearGradient(
  ctx: CanvasRenderingContext2D,
  gradient: GradientPaint,
  width: number,
  height: number,
  originX = 0,
  originY = 0,
): CanvasGradient {
  const { x1, y1, x2, y2 } = gradientLine(gradient.angle, width, height);
  const cx = width / 2 + originX;
  const cy = height / 2 + originY;
  const live = gradient.radial
    ? ctx.createRadialGradient(cx, cy, 0, cx, cy, gradientRadius(width, height))
    : ctx.createLinearGradient(x1 + originX, y1 + originY, x2 + originX, y2 + originY);
  live.addColorStop(0, gradient.from);
  live.addColorStop(1, gradient.to);
  return live;
}

interface ScaledPaths {
  width: number;
  height: number;
  view: VectorView;
  paths: Path2D[];
}

/**
 * Los trazados se escalan a la caja antes de pintarlos, no con el contexto: así un contorno
 * conserva su grosor aunque el objeto se estire en un solo eje.
 */
export class PathCache {
  private entry: ScaledPaths | null = null;

  paths(view: VectorView, width: number, height: number): Path2D[] {
    const current = this.entry;
    if (current && current.view === view && current.width === width && current.height === height) return current.paths;
    const scaleX = width / view.viewWidth;
    const scaleY = height / view.viewHeight;
    const fit = new DOMMatrix([scaleX, 0, 0, scaleY, -width / 2, -height / 2]);
    const paths = view.parts.map((part) => {
      const scaled = new Path2D();
      const source = new Path2D(part.d);
      scaled.addPath(source, part.transform ? fit.multiply(new DOMMatrix(part.transform)) : fit);
      return scaled;
    });
    this.entry = { width, height, view, paths };
    return paths;
  }
}

function paintPart(
  ctx: CanvasRenderingContext2D,
  part: PaintedPart,
  path: Path2D,
  box: { width: number; height: number },
  strokeScale: number,
): void {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * part.opacity;
  if (part.gradient) {
    ctx.fillStyle = linearGradient(ctx, part.gradient, box.width, box.height, -box.width / 2, -box.height / 2);
    ctx.fill(path, part.fillRule);
  } else if (part.fill) {
    ctx.fillStyle = part.fill;
    ctx.fill(path, part.fillRule);
  }
  if (part.stroke && part.strokeWidth > 0) {
    ctx.strokeStyle = part.stroke;
    ctx.lineWidth = part.strokeWidth * strokeScale;
    ctx.lineCap = part.linecap;
    ctx.lineJoin = part.linejoin;
    ctx.setLineDash(part.dash ? part.dash.map((value) => value * strokeScale) : []);
    ctx.stroke(path);
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = alpha;
}

/** Con el origen en el centro de la caja, como el resto de objetos del lienzo. */
export function paintVector(
  ctx: CanvasRenderingContext2D,
  view: VectorView,
  size: { width: number; height: number },
  cache: PathCache,
  shadowed: boolean,
): void {
  const { width, height } = size;
  const paths = cache.paths(view, width, height);
  const strokeScale = Math.min(width / view.viewWidth, height / view.viewHeight);
  const box = { width, height };
  const paintAll = () => view.parts.forEach((part, index) => paintPart(ctx, part, paths[index] as Path2D, box, strokeScale));
  paintAll();
  // La sombra de una pieza no debe caer sobre la anterior: se repinta encima sin sombra.
  if (shadowed && view.parts.length > 1) {
    ctx.shadowColor = 'transparent';
    paintAll();
  }
}

const MAX_TILE_PIXELS = 2048;
const MAX_CACHED_TILES = 12;
const tileCanvases = new Map<string, HTMLCanvasElement>();

function bakeTile(tile: Tile, color: string, base: string, pixels: number): HTMLCanvasElement {
  const key = `${tile.size}:${tile.layers[0]?.d.length}:${tile.layers.length}:${color}:${base}:${pixels}`;
  const known = tileCanvases.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = pixels;
  canvas.height = pixels;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, pixels, pixels);
    ctx.scale(pixels / tile.size, pixels / tile.size);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    for (const layer of tile.layers) {
      ctx.globalAlpha = layer.opacity;
      const path = new Path2D(layer.d);
      if (layer.mode === 'fill') {
        ctx.fill(path);
      } else {
        ctx.lineWidth = layer.strokeWidth ?? 1;
        ctx.stroke(path);
      }
    }
  }
  tileCanvases.set(key, canvas);
  if (tileCanvases.size > MAX_CACHED_TILES) {
    const oldest = tileCanvases.keys().next().value;
    if (oldest !== undefined) tileCanvases.delete(oldest);
  }
  return canvas;
}

/**
 * Rellena la página con una baldosa. `density` son píxeles reales por píxel del documento:
 * a 1 sale nítida en el PNG, y en el lienzo sube por potencias de dos con el zoom.
 */
export function paintTile(
  ctx: CanvasRenderingContext2D,
  page: { width: number; height: number },
  tile: Tile,
  paint: { color: string; base: string; scale: number },
  density: number,
): void {
  const side = tile.size * paint.scale;
  const steps = density === 1 ? 1 : 2 ** Math.ceil(Math.log2(Math.max(density, 1)));
  const pixels = Math.max(4, Math.min(MAX_TILE_PIXELS, Math.ceil(side * steps)));
  const pattern = ctx.createPattern(bakeTile(tile, paint.color, paint.base, pixels), 'repeat');
  if (!pattern) return;
  pattern.setTransform(new DOMMatrix().scale(side / pixels));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, page.width, page.height);
}

/** Mosaico de una imagen: el ancho de la baldosa es una fracción del ancho de la página. */
export function paintImageTile(
  ctx: CanvasRenderingContext2D,
  page: { width: number; height: number },
  image: { source: CanvasImageSource; width: number; height: number },
  scale: number,
): void {
  const pattern = ctx.createPattern(image.source, 'repeat');
  if (!pattern) return;
  const factor = (page.width * scale) / image.width;
  pattern.setTransform(new DOMMatrix().scale(factor));
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, page.width, page.height);
}
