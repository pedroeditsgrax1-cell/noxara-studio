// ¿Qué formatos de imagen sabe crear este navegador? (Etapa 10). Se pregunta codificando una
// imagen diminuta: si devuelve otro tipo (Safari antiguo devuelve PNG al pedir WebP), no se ofrece.
import { webpChunks } from '../../core/export/image';

export interface ImageSupport {
  webp: boolean;
  /** WebP sin pérdida (Chromium lo hace con calidad 1). */
  webpLossless: boolean;
}

let cached: Promise<ImageSupport> | null = null;

function encode(type: string, quality?: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const context = canvas.getContext('2d');
  if (context) {
    // Píxeles con color y transparencia a medias: así el WebP lleva también su canal alfa.
    const pixels = context.createImageData(4, 4);
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] = (i * 37) % 256;
      pixels.data[i + 1] = 90;
      pixels.data[i + 2] = 200;
      pixels.data[i + 3] = i % 8 === 0 ? 128 : 255;
    }
    context.putImageData(pixels, 0, 0);
  }
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export function imageSupport(): Promise<ImageSupport> {
  cached ??= (async () => {
    const lossy = await encode('image/webp', 0.8);
    if (!lossy || lossy.type !== 'image/webp') return { webp: false, webpLossless: false };
    const lossless = await encode('image/webp', 1);
    const chunks = lossless && lossless.type === 'image/webp' ? webpChunks(new Uint8Array(await lossless.arrayBuffer())) : [];
    return { webp: true, webpLossless: chunks.includes('VP8L') };
  })().catch(() => ({ webp: false, webpLossless: false }));
  return cached;
}
