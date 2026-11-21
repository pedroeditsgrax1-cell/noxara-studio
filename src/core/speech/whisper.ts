// Decodificación de Whisper (mejora, bloque 7). Puro: tokens, reglas de las marcas de tiempo,
// texto de los tokens y paso de segmentos a subtítulos. Las sesiones del modelo viven en el Worker
// (`ai/whisper.worker.ts`); aquí no hay red ni ONNX, así que se prueba en Vitest.

/** Lo que hace falta de `generation_config.json` y `config.json` del modelo. */
export interface WhisperConfig {
  eos: number;
  startOfTranscript: number;
  noTimestamps: number;
  transcribe: number;
  langToId: Record<string, number>;
  suppress: number[];
  beginSuppress: number[];
  layers: number;
  heads: number;
  headDim: number;
  mels: number;
  maxTarget: number;
}

type Dict = Record<string, unknown>;

export function parseWhisperConfig(generation: Dict, config: Dict): WhisperConfig {
  const number = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
  const heads = number(config.decoder_attention_heads, 8);
  const taskToId = (generation.task_to_id ?? {}) as Record<string, number>;
  return {
    eos: number(generation.eos_token_id, 50257),
    startOfTranscript: number(generation.decoder_start_token_id, 50258),
    noTimestamps: number(generation.no_timestamps_token_id, 50363),
    transcribe: number(taskToId.transcribe, 50359),
    langToId: (generation.lang_to_id ?? {}) as Record<string, number>,
    suppress: Array.isArray(generation.suppress_tokens) ? (generation.suppress_tokens as number[]) : [],
    beginSuppress: Array.isArray(generation.begin_suppress_tokens) ? (generation.begin_suppress_tokens as number[]) : [220, 50257],
    layers: number(config.decoder_layers, 6),
    heads,
    headDim: number(config.d_model, 512) / heads,
    mels: number(config.num_mel_bins, 80),
    maxTarget: number(config.max_target_positions, 448),
  };
}

/** Idiomas que se ofrecen (código de Whisper). Español primero. */
export const SPEECH_LANGUAGES = ['es', 'en', 'pt', 'fr', 'it', 'de', 'ca', 'nl', 'ja', 'zh', 'ko', 'ru', 'ar', 'hi', 'tr', 'pl'] as const;
export type SpeechLanguage = (typeof SPEECH_LANGUAGES)[number];

/** Una marca de tiempo vale 20 ms. */
export const TIMESTAMP_MS = 20;
/** La primera marca no puede pasar de 1 s (como en el modelo original). */
const MAX_INITIAL_TIMESTAMP = 50;

export function timestampBegin(config: WhisperConfig): number {
  return config.noTimestamps + 1;
}

/** Tokens del principio: inicio, idioma y «transcribir» (con marcas de tiempo). */
export function promptTokens(config: WhisperConfig, language: string): number[] {
  const lang = config.langToId[`<|${language}|>`];
  if (lang === undefined) throw new Error(`idioma ${language}`);
  return [config.startOfTranscript, lang, config.transcribe];
}

/**
 * Aplica las reglas de las marcas de tiempo a los logits del siguiente token (en el sitio). `seq`
 * son los tokens ya generados después del principio.
 */
export function applyRules(logits: Float32Array, seq: readonly number[], config: WhisperConfig): void {
  const begin = timestampBegin(config);
  const vocab = logits.length;
  const block = (from: number, to: number) => {
    for (let i = Math.max(0, from); i < Math.min(vocab, to); i += 1) logits[i] = -Infinity;
  };
  for (const id of config.suppress) if (id < vocab) logits[id] = -Infinity;
  // Ningún token especial salvo el final y las marcas.
  block(config.startOfTranscript, begin);
  if (seq.length === 0) for (const id of config.beginSuppress) if (id < vocab) logits[id] = -Infinity;

  const last = seq[seq.length - 1];
  const lastWasTimestamp = last !== undefined && last >= begin;
  const penultimate = seq[seq.length - 2];
  const penultimateWasTimestamp = seq.length < 2 || (penultimate !== undefined && penultimate >= begin);
  if (lastWasTimestamp) {
    if (penultimateWasTimestamp) block(begin, vocab);
    else block(0, config.eos);
  }
  const stamps = seq.filter((id) => id >= begin);
  if (stamps.length > 0) {
    const lastStamp = stamps[stamps.length - 1] as number;
    const floor = lastWasTimestamp && !penultimateWasTimestamp ? lastStamp : lastStamp + 1;
    block(begin, floor);
  }
  if (seq.length === 0) {
    block(0, begin);
    block(begin + MAX_INITIAL_TIMESTAMP + 1, vocab);
  }
  // Si la probabilidad de alguna marca supera a la del mejor texto, toca marca.
  let maxText = -Infinity;
  for (let i = 0; i < begin; i += 1) if ((logits[i] as number) > maxText) maxText = logits[i] as number;
  let maxStamp = -Infinity;
  for (let i = begin; i < vocab; i += 1) if ((logits[i] as number) > maxStamp) maxStamp = logits[i] as number;
  if (maxStamp > -Infinity && maxText > -Infinity) {
    let sum = 0;
    for (let i = begin; i < vocab; i += 1) {
      const value = logits[i] as number;
      if (value > -Infinity) sum += Math.exp(value - maxStamp);
    }
    // Comparación en logaritmos (sin normalizar: el divisor es el mismo).
    if (maxStamp + Math.log(sum) > maxText) block(0, begin);
  }
}

export function argmax(values: Float32Array, from = 0, to = values.length): number {
  let best = from;
  let max = -Infinity;
  for (let i = from; i < to; i += 1) {
    const value = values[i] as number;
    if (value > max) {
      max = value;
      best = i;
    }
  }
  return best;
}

// ---- Texto ----

/** Tabla de bytes ↔ caracteres de los tokens (la de GPT-2 que usa Whisper). */
function byteDecoder(): Map<string, number> {
  const bytes: number[] = [];
  for (let b = 33; b <= 126; b += 1) bytes.push(b);
  for (let b = 161; b <= 172; b += 1) bytes.push(b);
  for (let b = 174; b <= 255; b += 1) bytes.push(b);
  const chars = [...bytes];
  let extra = 0;
  for (let b = 0; b < 256; b += 1) {
    if (!bytes.includes(b)) {
      bytes.push(b);
      chars.push(256 + extra);
      extra += 1;
    }
  }
  const map = new Map<string, number>();
  bytes.forEach((byte, index) => map.set(String.fromCharCode(chars[index] as number), byte));
  return map;
}

export class WhisperVocab {
  private readonly byId: string[] = [];
  private readonly bytes = byteDecoder();

  constructor(vocab: Record<string, number>) {
    for (const [token, id] of Object.entries(vocab)) this.byId[id] = token;
  }

  /** Texto de unos tokens de texto (los especiales y las marcas se saltan). */
  decode(ids: readonly number[], config: WhisperConfig): string {
    const bytes: number[] = [];
    for (const id of ids) {
      if (id >= config.eos) continue;
      const token = this.byId[id];
      if (!token) continue;
      for (const char of token) {
        const byte = this.bytes.get(char);
        if (byte !== undefined) bytes.push(byte);
      }
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
  }
}

// ---- Segmentos ----

export interface SpeechSegment {
  /** Ms desde el inicio del audio. */
  start: number;
  end: number;
  text: string;
}

/**
 * Segmentos de un tramo: el texto entre dos marcas de tiempo. `offset` es el ms del audio donde
 * empieza el tramo y `limit` su final (lo que queda abierto acaba ahí). Devuelve también hasta
 * dónde se dio por leído el tramo (`consumed`, ms desde `offset`): si el último segmento quedó
 * abierto, el siguiente tramo empieza en su marca de inicio.
 */
export function segmentsFromTokens(tokens: readonly number[], config: WhisperConfig, vocab: WhisperVocab, offset: number, limit: number): { segments: SpeechSegment[]; consumed: number } {
  const begin = timestampBegin(config);
  const segments: SpeechSegment[] = [];
  let openStart: number | null = null;
  let text: number[] = [];
  let lastClosed = 0;
  for (const id of tokens) {
    if (id === config.eos) break;
    if (id >= begin) {
      const time = (id - begin) * TIMESTAMP_MS;
      if (openStart === null) {
        openStart = time;
        text = [];
      } else {
        const words = vocab.decode(text, config).trim();
        if (words) segments.push({ start: offset + openStart, end: offset + Math.max(time, openStart + TIMESTAMP_MS), text: words });
        lastClosed = time;
        openStart = null;
        text = [];
      }
      continue;
    }
    if (openStart === null) openStart = lastClosed;
    text.push(id);
  }
  const rest = openStart !== null ? vocab.decode(text, config).trim() : '';
  if (rest && openStart !== null) {
    // Quedó a medias: si hay un final cerrado de más de 1 s, el siguiente tramo empieza en su marca.
    if (openStart > 1000) return { segments, consumed: openStart };
    segments.push({ start: offset + openStart, end: limit, text: rest });
  }
  return { segments, consumed: limit - offset };
}

/** Quita lo que el modelo suele inventar en silencios y las repeticiones en bucle. */
export function cleanSegments(segments: readonly SpeechSegment[]): SpeechSegment[] {
  const out: SpeechSegment[] = [];
  for (const segment of segments) {
    const text = segment.text.replace(/\s+/g, ' ').trim();
    if (!text || /^[\s.,!?¡¿…-]*$/.test(text)) continue;
    const words = text.toLowerCase().split(' ');
    const unique = new Set(words);
    if (words.length >= 8 && unique.size / words.length < 0.25) continue;
    const previous = out[out.length - 1];
    if (previous && previous.text === text && segment.start - previous.end < 1500) {
      previous.end = Math.max(previous.end, segment.end);
      continue;
    }
    out.push({ start: Math.max(0, Math.round(segment.start)), end: Math.round(Math.max(segment.end, segment.start + 200)), text });
  }
  return out;
}

export interface TimedWord {
  text: string;
  start: number;
  end: number;
}

/**
 * Palabras de un segmento con su tiempo aproximado: el del segmento repartido según el largo de
 * cada palabra (más una pausa breve tras comas y puntos). No es la alineación exacta del modelo.
 */
export function wordTimings(segment: SpeechSegment): TimedWord[] {
  const words = segment.text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const weights = words.map((word) => word.length + 1.5 + (/[.,;:!?…]$/.test(word) ? 2 : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  const span = segment.end - segment.start;
  let at = segment.start;
  return words.map((word, index) => {
    const length = (span * (weights[index] as number)) / total;
    const timed = { text: word, start: Math.round(at), end: Math.round(at + length) };
    at += length;
    return timed;
  });
}

export interface Caption {
  start: number;
  end: number;
  text: string;
  /** Palabras con su tiempo (para resaltar la que se dice). */
  words: TimedWord[];
}

/** Parte los segmentos en subtítulos legibles: hasta `maxChars` caracteres y `maxMs` de duración. */
export function captionsFromSegments(segments: readonly SpeechSegment[], maxChars = 42, maxMs = 5000): Caption[] {
  const out: Caption[] = [];
  for (const segment of segments) {
    const words = wordTimings(segment);
    let current: TimedWord[] = [];
    const flush = () => {
      if (current.length === 0) return;
      const first = current[0] as TimedWord;
      const last = current[current.length - 1] as TimedWord;
      out.push({ start: first.start, end: last.end, text: current.map((word) => word.text).join(' '), words: current });
      current = [];
    };
    for (const word of words) {
      const length = current.reduce((sum, item) => sum + item.text.length + 1, 0) + word.text.length;
      const first = current[0];
      if (current.length > 0 && (length > maxChars || (first && word.end - first.start > maxMs))) flush();
      current.push(word);
      // Tras un punto se corta si ya hay algo.
      if (/[.!?…]$/.test(word.text) && current.length >= 3) flush();
    }
    flush();
  }
  return out;
}

/**
 * Para el estilo «palabra resaltada»: un subtítulo por palabra dicha, con el mismo texto de su
 * frase y esa palabra marcada (índice entre las palabras del texto).
 */
export function wordHighlightCues(caption: Caption): { start: number; end: number; text: string; word: number }[] {
  return caption.words.map((word, index) => ({
    start: word.start,
    end: index === caption.words.length - 1 ? caption.end : (caption.words[index + 1] as TimedWord).start,
    text: caption.text,
    word: index,
  }));
}
