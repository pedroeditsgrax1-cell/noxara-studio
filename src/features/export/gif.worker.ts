// Codificador de GIF fuera del hilo principal (Etapa 9). Cada fotograma lleva su paleta de 256
// colores (cuantización de gifenc, MIT): así los degradados y las fotos se ven mejor que con
// una paleta común. El hilo principal dibuja el siguiente mientras aquí se codifica este.
// Etapa 10: con fondo transparente, un color de la paleta es «nada» (el GIF solo admite píxeles
// del todo visibles o del todo transparentes) y cada fotograma borra el anterior al terminar.
import { GIFEncoder, applyPalette, quantize } from 'gifenc';

export type GifRequest =
  | { type: 'frame'; data: ArrayBuffer; width: number; height: number; delay: number; repeat: number; transparent?: boolean }
  | { type: 'finish' };

export type GifResponse = { type: 'frame-done' } | { type: 'done'; bytes: ArrayBuffer } | { type: 'error'; message: string };

/** Alfa a partir del cual un píxel cuenta como visible en un GIF transparente. */
const ALPHA_CUTOFF = 127;

const encoder = GIFEncoder();
let first = true;

function transparentFrame(rgba: Uint8ClampedArray, width: number, height: number, delay: number, repeat: number): void {
  // Los píxeles casi transparentes pasan a transparentes del todo; el resto, a opacos.
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = (rgba[i] as number) > ALPHA_CUTOFF ? 255 : 0;
  const palette = quantize(rgba, 256, { format: 'rgba4444', oneBitAlpha: true, clearAlpha: true });
  const index = applyPalette(rgba, palette, 'rgba4444');
  const clear = palette.findIndex((color) => color[3] === 0);
  encoder.writeFrame(index, width, height, {
    palette,
    delay,
    ...(first ? { repeat } : {}),
    ...(clear >= 0 ? { transparent: true, transparentIndex: clear } : {}),
    // 2: al pasar al siguiente fotograma se borra este (si no, se acumularían).
    dispose: 2,
  });
}

self.onmessage = (event: MessageEvent<GifRequest>) => {
  const message = event.data;
  try {
    if (message.type === 'frame') {
      const rgba = new Uint8ClampedArray(message.data);
      if (message.transparent) {
        transparentFrame(rgba, message.width, message.height, message.delay, message.repeat);
      } else {
        const palette = quantize(rgba, 256, { format: 'rgb565' });
        const index = applyPalette(rgba, palette, 'rgb565');
        encoder.writeFrame(index, message.width, message.height, {
          palette,
          delay: message.delay,
          ...(first ? { repeat: message.repeat } : {}),
        });
      }
      first = false;
      (self as unknown as Worker).postMessage({ type: 'frame-done' } satisfies GifResponse);
      return;
    }
    encoder.finish();
    const bytes = encoder.bytes();
    const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    (self as unknown as Worker).postMessage({ type: 'done', bytes: copy } satisfies GifResponse, [copy]);
  } catch (error) {
    (self as unknown as Worker).postMessage({ type: 'error', message: String(error) } satisfies GifResponse);
  }
};
