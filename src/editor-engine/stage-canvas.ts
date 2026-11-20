// Lienzo con página: dibuja el fondo de la página, recorta el contenido a ella y añade las
// ayudas encima. La zona de alrededor queda transparente: su tinte es CSS, así que nada de
// eso puede colarse en el diseño. Las ayudas siguen al tema; la página nunca.
import { ActiveSelection, Canvas } from 'fabric';
import type { FabricObject } from 'fabric';
import type { PageBackground } from '../core/document/model';
import { patternTile, textureTile } from '../core/document/patterns';
import { imageRects } from './geometry';
import { drawHole } from './image-object';
import type { PreviewImage } from './image-store';
import { linearGradient, paintImageTile, paintTile } from './paint';
import { palette } from './palette';
import type { SnapLine } from './snap';

/** Papel bajo la página: es parte del diseño, no del tema. */
export const PAGE_UNDERLAY = '#FFFFFF';
const MIN_GRID_PIXELS = 6;

export interface PageLook {
  width: number;
  height: number;
  background: PageBackground;
  /** Imagen del fondo, si ya está lista. */
  image: PreviewImage | null;
  /** Exportar sin el fondo de la página (Etapa 10): fondo transparente o el color de `paper`. */
  bare?: boolean;
  /** Papel bajo la página: por omisión blanco; `null`, nada (transparente). El JPG elige su color. */
  paper?: string | null;
}

function paintImageBackground(ctx: CanvasRenderingContext2D, look: PageLook, background: Extract<PageBackground, { type: 'image' }>): void {
  const { width, height, image } = look;
  if (!image) {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    drawHole(ctx, { width, height });
    ctx.restore();
    return;
  }
  if (background.fit === 'tile') {
    paintImageTile(ctx, look, image, background.scale);
    return;
  }
  const rects = imageRects(background.fit, image, { width, height });
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.drawImage(image.source, rects.sx, rects.sy, rects.sw, rects.sh, rects.dx, rects.dy, rects.dw, rects.dh);
  ctx.restore();
}

/** Fondo de la página. Lo usan el lienzo del editor y la exportación. */
export function paintPage(ctx: CanvasRenderingContext2D, look: PageLook, density: number): void {
  const { width, height, background } = look;
  // Debajo va blanco: un fondo con transparencia nunca deja ver el tinte de la interfaz.
  const paper = look.paper === undefined ? PAGE_UNDERLAY : look.paper;
  if (paper) {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
  }
  if (look.bare) return;
  switch (background.type) {
    case 'solid':
      ctx.fillStyle = background.color;
      ctx.fillRect(0, 0, width, height);
      break;
    case 'linear':
      ctx.fillStyle = linearGradient(ctx, background, width, height);
      ctx.fillRect(0, 0, width, height);
      break;
    case 'pattern':
      paintTile(ctx, look, patternTile(background.pattern), background, density);
      break;
    case 'texture':
      paintTile(ctx, look, textureTile(background.texture), background, density);
      break;
    case 'image':
      paintImageBackground(ctx, look, background);
      break;
  }
}

/** Opacidad de lo elegido que no está en el cabezal (mejora, bloque 4). */
export const INACTIVE_SELECTED_ALPHA = 0.3;

export class StageCanvas extends Canvas {
  look: PageLook | null = null;
  gridSize: number | null = null;
  snapLines: SnapLine[] = [];
  /**
   * Mejora, bloque 4: con la línea de tiempo abierta, lo que no está activo en el cabezal no se
   * dibuja ni se puede tocar; si está elegido, se ve atenuado para poder seguir editándolo.
   */
  inactive: ReadonlySet<FabricObject> = new Set();

  override _renderBackground(ctx: CanvasRenderingContext2D): void {
    if (!this.look) return;
    ctx.save();
    ctx.transform(...this.viewportTransform);
    paintPage(ctx, this.look, this.getZoom() * this.getRetinaScaling());
    ctx.restore();
  }

  override _checkTarget(obj: FabricObject, pointer: Parameters<Canvas['_checkTarget']>[1]): boolean {
    if (this.inactive.has(obj) && !this.getActiveObjects().includes(obj)) return false;
    return super._checkTarget(obj, pointer);
  }

  override _renderObjects(ctx: CanvasRenderingContext2D, objects: FabricObject[]): void {
    const look = this.look;
    if (!look) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, look.width, look.height);
    ctx.clip();
    if (this.inactive.size === 0) {
      super._renderObjects(ctx, objects);
    } else {
      const chosen = new Set(this.getActiveObjects());
      for (const object of objects) {
        if (!this.inactive.has(object)) {
          super._renderObjects(ctx, [object]);
        } else if (chosen.has(object) || (object instanceof ActiveSelection && object.getObjects().some((child) => chosen.has(child)))) {
          ctx.save();
          ctx.globalAlpha *= INACTIVE_SELECTED_ALPHA;
          super._renderObjects(ctx, [object]);
          ctx.restore();
        }
      }
    }
    if (this.gridSize) this.paintGrid(ctx, look, this.gridSize);
    ctx.restore();
    this.paintFrame(ctx, look);
    this.paintSnapLines(ctx);
  }

  private paintGrid(ctx: CanvasRenderingContext2D, look: PageLook, size: number): void {
    const zoom = this.getZoom();
    if (size * zoom < MIN_GRID_PIXELS) return;
    ctx.beginPath();
    for (let x = size; x < look.width; x += size) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, look.height);
    }
    for (let y = size; y < look.height; y += size) {
      ctx.moveTo(0, y);
      ctx.lineTo(look.width, y);
    }
    // El filo a contratono mantiene la cuadrícula visible si la página es del color del acento.
    ctx.strokeStyle = palette.gridEdge;
    ctx.lineWidth = 2 / zoom;
    ctx.stroke();
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1 / zoom;
    ctx.stroke();
  }

  /** Filo fino para que la página se distinga aunque su color se parezca al del entorno. */
  private paintFrame(ctx: CanvasRenderingContext2D, look: PageLook): void {
    const zoom = this.getZoom();
    ctx.strokeStyle = palette.frameEdge;
    ctx.lineWidth = 3 / zoom;
    ctx.strokeRect(0, 0, look.width, look.height);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1 / zoom;
    ctx.strokeRect(0, 0, look.width, look.height);
  }

  private paintSnapLines(ctx: CanvasRenderingContext2D): void {
    if (this.snapLines.length === 0) return;
    const zoom = this.getZoom();
    const stroke = (color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width / zoom;
      ctx.beginPath();
      for (const line of this.snapLines) {
        if (line.axis === 'x') {
          ctx.moveTo(line.position, line.start);
          ctx.lineTo(line.position, line.end);
        } else {
          ctx.moveTo(line.start, line.position);
          ctx.lineTo(line.end, line.position);
        }
      }
      ctx.stroke();
    };
    stroke(palette.edge, 3);
    stroke(palette.accent, 1.5);
  }

  /** Anula lo que empezó el primer dedo cuando el segundo convierte el gesto en pellizco. */
  cancelPointerGesture(): void {
    this._groupSelector = null;
    if (this._currentTransform) this.endCurrentTransform();
    this.clearContext(this.contextTop);
  }
}
