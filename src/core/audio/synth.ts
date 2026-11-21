// Piezas de síntesis de sonido propias (mejora, bloque 7). Puro y determinista: el mismo pedido da
// siempre las mismas muestras, en el navegador, en un Worker o en Vitest. Sin grabaciones de nadie:
// todo sale de osciladores, ruido, filtros y una reverberación sencilla.

/** Generador pseudoaleatorio repetible (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function midiHz(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/** Filtro bicuadrático (fórmulas clásicas de ecualizador de audio), una muestra cada vez. */
export class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  constructor(
    private readonly kind: 'lowpass' | 'highpass' | 'bandpass',
    private readonly sampleRate: number,
    frequency: number,
    q = 0.707,
  ) {
    this.set(frequency, q);
  }

  set(frequency: number, q = 0.707): void {
    const f = Math.min(this.sampleRate * 0.45, Math.max(10, frequency));
    const w = (2 * Math.PI * f) / this.sampleRate;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * Math.max(0.05, q));
    const a0 = 1 + alpha;
    let b0: number;
    let b1: number;
    let b2: number;
    if (this.kind === 'lowpass') {
      b0 = (1 - cos) / 2;
      b1 = 1 - cos;
      b2 = (1 - cos) / 2;
    } else if (this.kind === 'highpass') {
      b0 = (1 + cos) / 2;
      b1 = -(1 + cos);
      b2 = (1 + cos) / 2;
    } else {
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  step(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** Diente de sierra con las esquinas suavizadas (PolyBLEP): sin el zumbido metálico del ingenuo. */
export function sawSample(phase: number, increment: number): number {
  let value = 2 * phase - 1;
  if (phase < increment) {
    const t = phase / increment;
    value -= t + t - t * t - 1;
  } else if (phase > 1 - increment) {
    const t = (phase - 1) / increment;
    value -= t * t + t + t + 1;
  }
  return value;
}

/** Onda cuadrada suavizada (dos sierras restadas). */
export function squareSample(phase: number, increment: number, width = 0.5): number {
  const shifted = (phase + width) % 1;
  return sawSample(phase, increment) - sawSample(shifted, increment);
}

/** Mezcla en estéreo con un envío a la reverberación. Tiempos en segundos. */
export class Mix {
  readonly left: Float32Array;
  readonly right: Float32Array;
  readonly sendLeft: Float32Array;
  readonly sendRight: Float32Array;
  /** Sonidos que bajan con el bombo (efecto de «bombeo» de la música electrónica). */
  readonly pumpLeft: Float32Array;
  readonly pumpRight: Float32Array;
  readonly length: number;

  constructor(
    readonly sampleRate: number,
    seconds: number,
  ) {
    this.length = Math.max(1, Math.ceil(seconds * sampleRate));
    this.left = new Float32Array(this.length);
    this.right = new Float32Array(this.length);
    this.sendLeft = new Float32Array(this.length);
    this.sendRight = new Float32Array(this.length);
    this.pumpLeft = new Float32Array(this.length);
    this.pumpRight = new Float32Array(this.length);
  }

  private lastPan = Number.NaN;
  private panLeft = 1;
  private panRight = 1;

  /** Suma una muestra en `index` con panorama −1 (izquierda) a 1 y un envío a la reverberación. */
  add(index: number, value: number, pan: number, send: number, pump = false): void {
    if (index < 0 || index >= this.length) return;
    if (pan !== this.lastPan) {
      const angle = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4;
      this.panLeft = Math.cos(angle) * Math.SQRT2;
      this.panRight = Math.sin(angle) * Math.SQRT2;
      this.lastPan = pan;
    }
    const l = value * this.panLeft;
    const r = value * this.panRight;
    if (pump) {
      this.pumpLeft[index] = (this.pumpLeft[index] as number) + l;
      this.pumpRight[index] = (this.pumpRight[index] as number) + r;
    } else {
      this.left[index] = (this.left[index] as number) + l;
      this.right[index] = (this.right[index] as number) + r;
    }
    if (send > 0) {
      this.sendLeft[index] = (this.sendLeft[index] as number) + l * send;
      this.sendRight[index] = (this.sendRight[index] as number) + r * send;
    }
  }

  /** Suma una muestra ya repartida en izquierda y derecha. */
  addStereo(index: number, l: number, r: number, send: number, pump = false): void {
    if (index < 0 || index >= this.length) return;
    if (pump) {
      this.pumpLeft[index] = (this.pumpLeft[index] as number) + l;
      this.pumpRight[index] = (this.pumpRight[index] as number) + r;
    } else {
      this.left[index] = (this.left[index] as number) + l;
      this.right[index] = (this.right[index] as number) + r;
    }
    if (send > 0) {
      this.sendLeft[index] = (this.sendLeft[index] as number) + l * send;
      this.sendRight[index] = (this.sendRight[index] as number) + r * send;
    }
  }

  /** Índice de muestra de un instante. */
  at(seconds: number): number {
    return Math.round(seconds * this.sampleRate);
  }
}

class Comb {
  private index = 0;
  private store = 0;
  private readonly buffer: Float32Array;
  constructor(
    size: number,
    private readonly feedback: number,
    private readonly damp: number,
  ) {
    this.buffer = new Float32Array(Math.max(1, size));
  }
  step(x: number): number {
    const out = this.buffer[this.index] as number;
    this.store = out * (1 - this.damp) + this.store * this.damp;
    this.buffer[this.index] = x + this.store * this.feedback;
    this.index += 1;
    if (this.index >= this.buffer.length) this.index = 0;
    return out;
  }
}

class AllPass {
  private index = 0;
  private readonly buffer: Float32Array;
  constructor(size: number) {
    this.buffer = new Float32Array(Math.max(1, size));
  }
  step(x: number): number {
    const delayed = this.buffer[this.index] as number;
    const out = -x + delayed;
    this.buffer[this.index] = x + delayed * 0.5;
    this.index += 1;
    if (this.index >= this.buffer.length) this.index = 0;
    return out;
  }
}

/**
 * Reverberación de sala (ocho filtros peine y cuatro pasa todo por canal, con los retardos
 * clásicos de las reverberaciones de dominio público). `room` 0–1 alarga la cola.
 */
export function reverb(inputLeft: Float32Array, inputRight: Float32Array, sampleRate: number, room = 0.6, damp = 0.35): [Float32Array, Float32Array] {
  const scale = sampleRate / 44100;
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const passes = [556, 441, 341, 225];
  const feedback = 0.7 + 0.28 * Math.max(0, Math.min(1, room));
  const make = (spread: number) => ({
    combs: combs.map((size) => new Comb(Math.round((size + spread) * scale), feedback, damp)),
    passes: passes.map((size) => new AllPass(Math.round((size + spread) * scale))),
  });
  const left = make(0);
  const right = make(23);
  const outLeft = new Float32Array(inputLeft.length);
  const outRight = new Float32Array(inputRight.length);
  for (let i = 0; i < inputLeft.length; i += 1) {
    const input = ((inputLeft[i] as number) + (inputRight[i] as number)) * 0.5 * 0.03;
    let l = 0;
    let r = 0;
    for (const comb of left.combs) l += comb.step(input);
    for (const comb of right.combs) r += comb.step(input);
    for (const pass of left.passes) l = pass.step(l);
    for (const pass of right.passes) r = pass.step(r);
    outLeft[i] = l;
    outRight[i] = r;
  }
  return [outLeft, outRight];
}

/** Envolvente ADSR en `t` segundos de una nota que dura `length` (el relevo empieza al soltarla). */
export function adsr(t: number, length: number, attack: number, decay: number, sustain: number, release: number): number {
  if (t < 0) return 0;
  const held = t < attack ? t / attack : t < attack + decay ? 1 - ((t - attack) / decay) * (1 - sustain) : sustain;
  if (t <= length) return held;
  const atRelease = length < attack ? length / attack : length < attack + decay ? 1 - ((length - attack) / decay) * (1 - sustain) : sustain;
  const after = t - length;
  return after >= release ? 0 : atRelease * (1 - after / release);
}

const SINE_SIZE = 4096;
const SINE = Float32Array.from({ length: SINE_SIZE + 1 }, (_, i) => Math.sin((2 * Math.PI * i) / SINE_SIZE));

/** Seno rápido por tabla (fase en vueltas, cualquier valor). */
export function fastSin(phase: number): number {
  const x = (phase - Math.floor(phase)) * SINE_SIZE;
  const i = x | 0;
  const f = x - i;
  return (SINE[i] as number) + ((SINE[i + 1] as number) - (SINE[i] as number)) * f;
}

/** Saturación suave (tangente hiperbólica normalizada). */
export function soft(x: number, drive = 1): number {
  return Math.tanh(x * drive) / Math.tanh(drive);
}
