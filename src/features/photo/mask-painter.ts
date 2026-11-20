// Pinta la máscara de una foto. Vive en el espacio del original (sigue al contenido al
// recortar o girar) y cada trazo se guarda como un recurso nuevo: deshacer es volver al anterior.
import { assetIdFromRef, assetRef } from '../../core/document/model';
import { newId } from '../../core/ids';
import { editorMaskSize } from '../../core/matte/size';
import { t } from '../../i18n/es-MX';
import { addAssets, getAsset } from '../../storage/assets';
import type { AssetRecord } from '../../storage/types';

export interface Dab {
  /** Centro en píxeles de la máscara. */
  x: number;
  y: number;
  radius: number;
}

export class MaskPainter {
  private canvas: HTMLCanvasElement | null = null;
  /** El Borrador lee la capa a menudo: el lienzo se prepara para lecturas rápidas. */
  private readonly readable: boolean;

  constructor(options: { readable?: boolean } = {}) {
    this.readable = options.readable ?? false;
  }
  /** Recurso que hay pintado ahora en el lienzo de la máscara (`null`: máscara vacía nueva). */
  private loaded: string | null | undefined = undefined;

  get size(): { width: number; height: number } | null {
    return this.canvas ? { width: this.canvas.width, height: this.canvas.height } : null;
  }

  /** Deja en el lienzo la máscara del documento. Tras deshacer, vuelve a leer la que toque. */
  async ensure(src: string | null, aspect: number): Promise<void> {
    if (this.canvas && this.loaded === src) return;
    // La misma medida que la máscara de «Quitar fondo»: así se pinta encima sin remuestrear.
    const { width, height } = editorMaskSize(aspect);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: this.readable });
    if (!context) throw new Error('sin lienzo');
    context.fillStyle = 'black';
    context.fillRect(0, 0, width, height);
    const assetId = src ? assetIdFromRef(src) : null;
    if (assetId) {
      const asset = await getAsset(assetId);
      if (asset) {
        const bitmap = await createImageBitmap(asset.blob);
        context.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();
      }
    }
    if (this.canvas) this.canvas.width = 0;
    this.canvas = canvas;
    this.loaded = src;
  }

  /** Pinta (o borra) una serie de toques con borde suave según la dureza. */
  paint(dabs: readonly Dab[], hardness: number, erase: boolean): void {
    const context = this.canvas?.getContext('2d');
    if (!context) return;
    const inner = Math.min(0.98, hardness / 100);
    for (const dab of dabs) {
      const gradient = context.createRadialGradient(dab.x, dab.y, dab.radius * inner, dab.x, dab.y, dab.radius);
      const tone = erase ? '0, 0, 0' : '255, 255, 255';
      gradient.addColorStop(0, `rgba(${tone}, 1)`);
      gradient.addColorStop(1, `rgba(${tone}, 0)`);
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(dab.x, dab.y, dab.radius, 0, Math.PI * 2);
      context.fill();
    }
  }

  /** Lo pintado, en grises (255 = pintado). Lo usa el Borrador para sumar zonas calculadas. */
  readLayer(): Uint8Array | null {
    const canvas = this.canvas;
    const context = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !context) return null;
    const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const layer = new Uint8Array(canvas.width * canvas.height);
    for (let p = 0; p < layer.length; p += 1) layer[p] = rgba[p * 4] as number;
    return layer;
  }

  /** Sustituye lo pintado por unos grises del mismo tamaño. */
  writeLayer(layer: Uint8Array): void {
    const canvas = this.canvas;
    const context = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !context || layer.length !== canvas.width * canvas.height) return;
    const image = context.createImageData(canvas.width, canvas.height);
    for (let p = 0; p < layer.length; p += 1) {
      const value = layer[p] as number;
      image.data[p * 4] = value;
      image.data[p * 4 + 1] = value;
      image.data[p * 4 + 2] = value;
      image.data[p * 4 + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }

  /** Guarda la máscara como recurso nuevo del proyecto y devuelve su referencia. */
  async save(projectId: string, name: string = t.photo.mask.assetName): Promise<string> {
    const canvas = this.canvas;
    if (!canvas) throw new Error('sin máscara');
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('png'))), 'image/png'),
    );
    const record: AssetRecord = {
      id: newId(),
      name,
      type: 'image/png',
      category: 'other',
      size: blob.size,
      width: canvas.width,
      height: canvas.height,
      favorite: false,
      folderId: null,
      createdAt: Date.now(),
      origin: 'project',
      blob,
      role: 'mask',
      ownerId: projectId,
    };
    await addAssets([record]);
    const src = assetRef(record.id);
    this.loaded = src;
    return src;
  }

  dispose(): void {
    if (this.canvas) this.canvas.width = 0;
    this.canvas = null;
    this.loaded = undefined;
  }
}

/** Toques repartidos a lo largo de un tramo, a un cuarto de radio: el trazo sale continuo. */
export function dabsAlong(from: Dab, to: Dab): Dab[] {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const step = Math.max(1, to.radius / 4);
  const count = Math.max(1, Math.ceil(distance / step));
  return Array.from({ length: count }, (_, index) => {
    const k = (index + 1) / count;
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, radius: from.radius + (to.radius - from.radius) * k };
  });
}
