// Leer y escribir píxeles fuera del DOM cuando se puede (OffscreenCanvas en un Worker) y con un
// <canvas> si no. Lo usan el Worker de imagen y el de IA.
import type { RGBAImage } from '../core/photo/pipeline';

type Canvas2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

export function makeContext(width: number, height: number): Canvas2D {
  if (typeof OffscreenCanvas !== 'undefined') {
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    if (context) return context;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('sin lienzo');
  return context;
}

export async function readPixels(input: { bitmap?: ImageBitmap; blob?: Blob }, maxSide: number): Promise<RGBAImage> {
  let bitmap = input.bitmap ?? (await createImageBitmap(input.blob as Blob));
  const longest = Math.max(bitmap.width, bitmap.height);
  if (longest > maxSide) {
    const scale = maxSide / longest;
    const resized = await createImageBitmap(bitmap, {
      resizeWidth: Math.max(1, Math.round(bitmap.width * scale)),
      resizeHeight: Math.max(1, Math.round(bitmap.height * scale)),
      resizeQuality: 'high',
    });
    bitmap.close();
    bitmap = resized;
  }
  const { width, height } = bitmap;
  const context = makeContext(width, height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { width, height, data: context.getImageData(0, 0, width, height).data };
}

/** Codifica a PNG (sin pérdida): el parche guardado da los mismos píxeles al leerse. */
export async function encodePng(image: RGBAImage): Promise<Blob> {
  const context = makeContext(image.width, image.height);
  context.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), 0, 0);
  const canvas = context.canvas;
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) return canvas.convertToBlob({ type: 'image/png' });
  return new Promise((resolve, reject) =>
    (canvas as HTMLCanvasElement).toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png'),
  );
}
