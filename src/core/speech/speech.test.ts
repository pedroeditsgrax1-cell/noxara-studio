// Mejora, bloque 7: espectrograma de Whisper, reglas de las marcas de tiempo, texto y subtítulos.
import { describe, expect, it } from 'vitest';
import { CHUNK_SAMPLES, FRAMES, fft, logMelSpectrogram, melFilterbank, WHISPER_RATE } from './mel';
import { applyRules, captionsFromSegments, cleanSegments, parseWhisperConfig, promptTokens, segmentsFromTokens, timestampBegin, wordHighlightCues, wordTimings, WhisperVocab } from './whisper';

const CONFIG = parseWhisperConfig(
  { eos_token_id: 50257, decoder_start_token_id: 50258, no_timestamps_token_id: 50363, task_to_id: { transcribe: 50359 }, lang_to_id: { '<|es|>': 50262, '<|en|>': 50259 }, suppress_tokens: [1, 2], begin_suppress_tokens: [220, 50257] },
  { decoder_attention_heads: 8, d_model: 512, decoder_layers: 6, num_mel_bins: 80, max_target_positions: 448 },
);
const BEGIN = timestampBegin(CONFIG);
const VOCAB_SIZE = 51865;

describe('espectrograma log-mel', () => {
  it('la FFT de base mixta coincide con la transformada directa (400 puntos)', () => {
    const n = 400;
    const re = Float64Array.from({ length: n }, (_, i) => Math.sin(i * 0.3) + 0.2 * Math.cos(i * 1.7));
    const im = new Float64Array(n);
    const [outRe, outIm] = fft(re, im);
    for (const k of [0, 1, 37, 200, 399]) {
      let sumRe = 0;
      let sumIm = 0;
      for (let t = 0; t < n; t += 1) {
        sumRe += (re[t] as number) * Math.cos((-2 * Math.PI * k * t) / n);
        sumIm += (re[t] as number) * Math.sin((-2 * Math.PI * k * t) / n);
      }
      expect(outRe[k]).toBeCloseTo(sumRe, 6);
      expect(outIm[k]).toBeCloseTo(sumIm, 6);
    }
  });

  it('banco de filtros mel: 80 bandas triangulares que cubren 0–8 kHz', () => {
    const filters = melFilterbank(80);
    expect(filters.length).toBe(80 * 201);
    for (let m = 0; m < 80; m += 1) {
      const row = filters.subarray(m * 201, (m + 1) * 201);
      expect(Math.max(...row)).toBeGreaterThan(0);
    }
    // La banda 0 empieza en 0 Hz; la última llega cerca de 8 kHz.
    expect(filters[1]).toBeGreaterThan(0);
    expect(filters[79 * 201 + 199]).toBeGreaterThan(0);
  });

  it('un tono de 1 kHz enciende la banda mel de 1 kHz y la escala queda en el rango de Whisper', () => {
    const samples = Float32Array.from({ length: WHISPER_RATE * 2 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 1000 * i) / WHISPER_RATE));
    const mel = logMelSpectrogram(samples);
    expect(mel.length).toBe(80 * FRAMES);
    const frame = 50;
    let best = 0;
    for (let m = 1; m < 80; m += 1) if ((mel[m * FRAMES + frame] as number) > (mel[best * FRAMES + frame] as number)) best = m;
    // En la escala mel de Slaney 1 kHz está en el mel 15, cerca de la banda 26 de 80.
    expect(Math.abs(best - 26)).toBeLessThanOrEqual(2);
    let max = -Infinity;
    let min = Infinity;
    for (const value of mel) {
      max = Math.max(max, value);
      min = Math.min(min, value);
    }
    expect(max).toBeLessThanOrEqual(1.6);
    // Piso a 8 unidades de log10 del máximo: (x + 4) / 4 deja 2 de margen.
    expect(min).toBeGreaterThanOrEqual(max - 2.01);
    expect(CHUNK_SAMPLES).toBe(480000);
  });
});

describe('decodificación', () => {
  it('principio con idioma y tarea', () => {
    expect(promptTokens(CONFIG, 'es')).toEqual([50258, 50262, 50359]);
    expect(() => promptTokens(CONFIG, 'xx')).toThrow();
  });

  it('reglas de las marcas: primero una marca (≤ 1 s), luego texto, marcas en pareja y sin ir atrás', () => {
    const first = new Float32Array(VOCAB_SIZE).fill(0);
    first[100] = 5;
    first[BEGIN + 80] = 9;
    first[BEGIN + 10] = 1;
    applyRules(first, [], CONFIG);
    expect(first[100]).toBe(-Infinity);
    expect(first[BEGIN + 80]).toBe(-Infinity);
    expect(first[BEGIN + 10]).toBe(1);
    // Tras texto y una marca suelta: toca marca (no texto) o el final.
    const afterOne = new Float32Array(VOCAB_SIZE).fill(0);
    applyRules(afterOne, [BEGIN, 300, BEGIN + 50], CONFIG);
    expect(afterOne[300]).toBe(-Infinity);
    expect(afterOne[BEGIN + 49]).toBe(-Infinity);
    expect(afterOne[BEGIN + 50]).toBe(0);
    // Tras dos marcas seguidas: texto.
    const afterPair = new Float32Array(VOCAB_SIZE).fill(0);
    afterPair[400] = 3;
    applyRules(afterPair, [BEGIN, 300, BEGIN + 50, BEGIN + 50], CONFIG);
    expect(afterPair[BEGIN + 60]).toBe(-Infinity);
    expect(afterPair[400]).toBe(3);
    // Los especiales (inicio, idiomas, tarea, «sin marcas») nunca salen.
    expect(afterPair[CONFIG.noTimestamps]).toBe(-Infinity);
    expect(afterPair[50262]).toBe(-Infinity);
  });

  it('segmentos entre marcas, el texto en UTF-8 y lo que queda abierto', () => {
    // «Hola» = H o l a; «Ġqué» con byte-level: Ġ es el espacio y «é» son dos bytes (C3 A9), que la
    // tabla de GPT-2 escribe como los caracteres U+00C3 y U+00A9.
    const vocab = new WhisperVocab({ Hola: 1, 'Ġqu': 2, [String.fromCharCode(0xc3, 0xa9)]: 3, 'Ġtal': 4 });
    const tokens = [BEGIN, 1, BEGIN + 50, BEGIN + 50, 2, 3, 4, BEGIN + 120, CONFIG.eos];
    const { segments, consumed } = segmentsFromTokens(tokens, CONFIG, vocab, 10000, 40000);
    expect(segments).toEqual([
      { start: 10000, end: 11000, text: 'Hola' },
      { start: 11000, end: 12400, text: 'qué tal' },
    ]);
    expect(consumed).toBe(30000);
    const open = segmentsFromTokens([BEGIN, 1, BEGIN + 100, BEGIN + 100, 4], CONFIG, vocab, 0, 30000);
    expect(open.consumed).toBe(2000);
    expect(open.segments).toHaveLength(1);
  });

  it('limpia lo inventado y las repeticiones', () => {
    const clean = cleanSegments([
      { start: 0, end: 1000, text: ' Hola  a todos ' },
      { start: 1000, end: 2000, text: '...' },
      { start: 2000, end: 9000, text: 'sí sí sí sí sí sí sí sí sí sí' },
      { start: 9000, end: 9500, text: 'Hola a todos' },
    ]);
    expect(clean).toEqual([{ start: 0, end: 1000, text: 'Hola a todos' }, { start: 9000, end: 9500, text: 'Hola a todos' }]);
  });
});

describe('de frases a subtítulos', () => {
  it('palabras con tiempos repartidos dentro de la frase', () => {
    const words = wordTimings({ start: 1000, end: 3000, text: 'Hola, ¿cómo estás?' });
    expect(words.map((word) => word.text)).toEqual(['Hola,', '¿cómo', 'estás?']);
    expect(words[0]?.start).toBe(1000);
    expect(words[2]?.end).toBe(3000);
    for (let i = 1; i < words.length; i += 1) expect(words[i]?.start).toBe(words[i - 1]?.end);
  });

  it('subtítulos de hasta 42 caracteres y 5 s; palabra resaltada una a una', () => {
    const long = 'esta es una frase bastante larga que no cabe en una sola línea de subtítulos y hay que partirla';
    const captions = captionsFromSegments([{ start: 0, end: 8000, text: long }]);
    expect(captions.length).toBeGreaterThan(1);
    for (const caption of captions) {
      expect(caption.text.length).toBeLessThanOrEqual(42);
      expect(caption.end - caption.start).toBeLessThanOrEqual(5200);
    }
    expect(captions.map((caption) => caption.text).join(' ')).toBe(long);
    const cues = wordHighlightCues(captions[0] as (typeof captions)[number]);
    expect(cues).toHaveLength((captions[0] as (typeof captions)[number]).words.length);
    expect(cues.map((cue) => cue.word)).toEqual(cues.map((_, index) => index));
    expect(cues[0]?.text).toBe(captions[0]?.text);
  });
});
