// Archivo WAV (PCM de 16 bits) a partir de muestras (mejora, bloque 7). Puro. Es el formato con el
// que la música y los efectos propios entran en la biblioteca: lo abre cualquier navegador y viaja
// en el .noxara como cualquier audio.

export function encodeWav(channels: readonly Float32Array[], sampleRate: number): Uint8Array {
  const count = channels.length;
  const frames = channels[0]?.length ?? 0;
  const dataBytes = frames * count * 2;
  const out = new Uint8Array(44 + dataBytes);
  const view = new DataView(out.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) out[offset + i] = value.charCodeAt(i);
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, count, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * count * 2, true);
  view.setUint16(32, count * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, dataBytes, true);
  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < count; channel += 1) {
      const value = Math.max(-1, Math.min(1, (channels[channel] as Float32Array)[frame] as number));
      view.setInt16(offset, value < 0 ? Math.round(value * 32768) : Math.round(value * 32767), true);
      offset += 2;
    }
  }
  return out;
}

/** Lee un WAV PCM de 16 bits (el que escribe `encodeWav`); para las pruebas y para volver a analizarlo. */
export function decodeWav(bytes: Uint8Array): { sampleRate: number; channels: Float32Array[] } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const dataBytes = view.getUint32(40, true);
  const frames = dataBytes / (count * 2);
  const channels = Array.from({ length: count }, () => new Float32Array(frames));
  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < count; channel += 1) {
      (channels[channel] as Float32Array)[frame] = view.getInt16(offset, true) / 32768;
      offset += 2;
    }
  }
  return { sampleRate, channels };
}
