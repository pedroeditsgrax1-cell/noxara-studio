// Objetos del lienzo dibujados con trazados: formas, líneas, vectores y marcos.
// Se pintan directo y no con la caché de Fabric: un contorno puede salirse de la caja.
import { FabricObject } from 'fabric';
import type { FrameObject } from '../core/document/model';
import { FRAME_VIEW, framePath, type VectorView } from '../core/document/vector';
import { imageRects } from './geometry';
import { ImageBox } from './image-object';
import { PathCache, paintVector } from './paint';

export class VectorBox extends FabricObject {
  static type = 'noxara-vector';

  view: VectorView | null = null;
  /** Solo al exportar a SVG (`svg-objects.ts`): la opacidad, que se aplica a cada pieza. */
  svgAlpha = 1;
  private readonly cache = new PathCache();

  shouldCache(): boolean {
    return false;
  }

  _render(ctx: CanvasRenderingContext2D): void {
    if (this.view) paintVector(ctx, this.view, this, this.cache, this.shadow !== null);
  }
}

/** Imagen recortada a una forma. Sin imagen se ve el relleno, igual que en el PNG. */
export class FrameBox extends ImageBox {
  static type = 'noxara-frame';

  shape: FrameObject['shape'] = 'circle';
  plate = 'transparent';
  edge: string | null = null;
  edgeWidth = 0;
  /** Solo al exportar a SVG: la opacidad, aplicada a relleno, foto y contorno por separado. */
  svgAlpha = 1;
  private readonly cache = new PathCache();
  private view: VectorView | null = null;

  private outline(): Path2D {
    if (!this.view || this.view.parts[0]?.d !== framePath(this.shape)) {
      this.view = {
        viewWidth: FRAME_VIEW,
        viewHeight: FRAME_VIEW,
        parts: [
          {
            d: framePath(this.shape),
            fill: null,
            stroke: null,
            strokeWidth: 0,
            opacity: 1,
            linecap: 'butt',
            linejoin: 'round',
            fillRule: 'nonzero',
            transform: null,
          },
        ],
      };
    }
    return this.cache.paths(this.view, this.width, this.height)[0] as Path2D;
  }

  override _render(ctx: CanvasRenderingContext2D): void {
    const outline = this.outline();
    // El relleno lleva la sombra: el recorte de la imagen la cortaría.
    ctx.fillStyle = this.plate;
    ctx.fill(outline);
    ctx.shadowColor = 'transparent';
    if (this.preview) {
      ctx.save();
      ctx.clip(outline);
      const rects = imageRects(this.fit, this.preview, { width: this.width, height: this.height });
      ctx.drawImage(this.preview.source, rects.sx, rects.sy, rects.sw, rects.sh, rects.dx, rects.dy, rects.dw, rects.dh);
      ctx.restore();
    }
    if (this.edge && this.edgeWidth > 0) {
      ctx.strokeStyle = this.edge;
      ctx.lineWidth = this.edgeWidth;
      ctx.lineJoin = 'round';
      ctx.stroke(outline);
    }
  }
}
