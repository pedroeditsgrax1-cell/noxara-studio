// Imagen del lienzo: una caja que dibuja la imagen ajustada dentro, igual que el modelo.
// La caja y el archivo original no tienen por qué tener la misma proporción.
import { FabricObject } from 'fabric';
import type { ClipLook, ImageObject } from '../core/document/model';
import type { CropRect } from '../core/photo/types';
import { drawBlurredFill, drawWithLook, framedRects, newDrawCache } from './clip-draw';
import type { PreviewImage } from './image-store';
import { palette } from './palette';

export class ImageBox extends FabricObject {
  static type = 'noxara-image';

  fit: ImageObject['fit'] = 'contain';
  preview: PreviewImage | null = null;
  /** Clave de la imagen pedida: la que llegue con otra clave ya no vale. */
  wanted: string | null = null;
  /**
   * Solo al exportar a SVG (Etapa 10): la imagen ya codificada. Su `_toSVG` lo pone
   * `svg-objects.ts`, que llega en un trozo aparte solo al exportar.
   */
  svgHref: string | null = null;
  /** Al exportar a SVG: `svgHref` ya es la caja entera dibujada (encuadre, fondo o ajustes). */
  svgBaked: { width: number; height: number } | null = null;
  /** Encuadre de clip (mejora, bloque 2): parte del archivo que se usa y fondo desenfocado. */
  crop: CropRect | null = null;
  blurFill = false;
  /** Ajustes y croma de un clip de video, aplicados a cada fotograma. */
  look: ClipLook | null = null;
  private readonly blurCache = newDrawCache();
  private readonly lookCache = newDrawCache();

  /** El dibujo final se hace desde un mapa de bits ya reducido: una caché más no aporta. */
  shouldCache(): boolean {
    return false;
  }

  /** ¿Dibuja algo más que la imagen ajustada a su caja? */
  get framed(): boolean {
    return this.crop !== null || this.blurFill || this.look !== null;
  }

  _render(ctx: CanvasRenderingContext2D): void {
    const box = { width: this.width, height: this.height };
    if (!this.preview) {
      drawHole(ctx, box);
      return;
    }
    const rects = framedRects(this.fit, this.preview, box, this.crop);
    if (this.blurFill) drawBlurredFill(ctx, this.preview.source, this.preview, this.crop, box, this.blurCache);
    if (this.look) {
      drawWithLook(ctx, this.preview.source, rects, this.look, this.lookCache);
      return;
    }
    ctx.drawImage(this.preview.source, rects.sx, rects.sy, rects.sw, rects.sh, rects.dx, rects.dy, rects.dw, rects.dh);
  }
}

/**
 * Mismo hueco que la miniatura: una imagen que no se pudo leer se ve, no desaparece. Es un
 * aviso de la interfaz, no parte del diseño: exportar con un hueco da error.
 */
export function drawHole(ctx: CanvasRenderingContext2D, { width, height }: { width: number; height: number }): void {
  ctx.fillStyle = palette.holeFill;
  ctx.fillRect(-width / 2, -height / 2, width, height);
  ctx.strokeStyle = palette.holeLine;
  ctx.lineWidth = Math.max(width, height) / 150;
  ctx.beginPath();
  ctx.moveTo(-width / 2, -height / 2);
  ctx.lineTo(width / 2, height / 2);
  ctx.moveTo(width / 2, -height / 2);
  ctx.lineTo(-width / 2, height / 2);
  ctx.stroke();
}
