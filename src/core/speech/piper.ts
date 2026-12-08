// Voz Piper (versión 1.2.2): de fonemas a los números que recibe el modelo, y sus ajustes.
// El mapa es el de todas las voces Piper con fonemas de eSpeak (`phoneme_id_map` de su .onnx.json).
// Puro.

const SYMBOLS =
  '_^$ !\'(),-.:;?abcdefhijklmnopqrstuvwxyzæçðøħŋœǀǁǂǃɐɑɒɓɔɕɖɗɘəɚɛɜɞɟɠɡɢɣɤɥɦɧɨɪɫɬɭɮɯɰɱɲɳɴɵɶɸɹɺɻɽɾʀʁʂʃʄʈʉʊʋʌʍʎʏʐʑʒʔʕʘʙʛʜʝʟʡʢʲˈˌːˑ˞βθχᵻⱱ0123456789̧̪̯̩̃ʰˤε↓#"↑̺̻';

/** Símbolo → id, en el orden de Piper (0 = «_» … 153). */
export const PIPER_PHONEME_IDS: ReadonlyMap<string, number> = new Map([...SYMBOLS].map((symbol, index) => [symbol, index]));

const PAD = 0;
const BOS = 1;
const EOS = 2;

export const PIPER_SAMPLE_RATE = 22050;
export const PIPER_NOISE_SCALE = 0.667;
export const PIPER_NOISE_W = 0.8;

/**
 * Ids para el modelo: inicio, cada fonema seguido de «_» y fin. Lo que la voz no conoce se salta.
 * `map` permite usar el del archivo .onnx.json si se tiene.
 */
export function phonemesToIds(phonemes: string, map: ReadonlyMap<string, number> = PIPER_PHONEME_IDS): number[] {
  const ids = [BOS, PAD];
  for (const symbol of phonemes) {
    const id = map.get(symbol);
    if (id === undefined) continue;
    ids.push(id, PAD);
  }
  ids.push(EOS);
  return ids;
}

/** Velocidad de lectura (1 normal, 1.3 más rápido) → `length_scale` de Piper. */
export function lengthScale(speed: number): number {
  const clamped = Math.min(2, Math.max(0.5, speed));
  return 1 / clamped;
}
