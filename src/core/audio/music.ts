// Música propia (mejora, bloque 7): doce estilos compuestos por código (acordes, ritmo, bajo y
// melodía) y tocados con los instrumentos sintetizados de `instruments.ts`. Sin grabaciones de
// terceros. Puro y determinista: el mismo estilo, duración y variante dan las mismas muestras, y
// se conocen los golpes (cada tiempo del compás) para el «ajuste al ritmo».
import { bass, bell, clap, drone, epiano, hat, kick, lead, pad, piano, pluck, riser, shaker, snare, softBass, strings, sub808, tom, vinyl } from './instruments';
import { Biquad, Mix, reverb, rng, soft } from './synth';

export const MUSIC_STYLES = [
  'energetico',
  'tranquilo',
  'corporativo',
  'epico',
  'lofi',
  'electronico',
  'hiphop',
  'synthwave',
  'acustico',
  'suspenso',
  'alegre',
  'ambiental',
] as const;
export type MusicStyle = (typeof MUSIC_STYLES)[number];

import { MUSIC_RATE } from './rate';

export { MUSIC_RATE };
export const MIN_MUSIC_S = 5;
export const MAX_MUSIC_S = 180;
/** Lo que suena después del último compás cuando no es un bucle (el acorde final se apaga). */
export const ENDING_S = 3;

export interface MusicRequest {
  style: MusicStyle;
  /** Segundos pedidos (se ajusta a compases enteros). */
  seconds: number;
  /** Sin principio ni final: el último compás enlaza con el primero sin corte. */
  loop: boolean;
  /** Otra melodía y otros detalles del mismo estilo. */
  variant?: number;
  sampleRate?: number;
}

export interface RenderedAudio {
  sampleRate: number;
  channels: Float32Array[];
  /** Golpes (cada tiempo del compás), en ms desde el inicio. */
  beats: number[];
  bpm: number;
  bars: number;
}

interface BarContext {
  mix: Mix;
  /** Segundos donde empieza el compás. */
  start: number;
  /** Segundos de un tiempo. */
  beat: number;
  /** Acorde en notas MIDI (octava media) y nota del bajo. */
  chord: number[];
  root: number;
  index: number;
  bars: number;
  /** 0–1: en la introducción suena menos. */
  level: number;
  rand: () => number;
  /** Instante (s) de una posición en tiempos (0–4), con el swing del estilo. */
  at: (beats: number) => number;
  kicks: number[];
  motif: number[];
}

interface Style {
  bpm: number;
  /** Nota MIDI de la tónica de los acordes. */
  key: number;
  progression: number[][];
  swing: number;
  room: number;
  wet: number;
  /** Bombeo con el bombo (electrónica). */
  pump?: boolean;
  /** Filtro final (lo-fi). */
  lowpass?: number;
  bar: (context: BarContext) => void;
  ending?: (context: BarContext) => void;
}

const drums = (context: BarContext) => context.level >= 1;

function addKick(context: BarContext, beats: number, gain: number, tone = 1): void {
  const time = context.at(beats);
  context.kicks.push(time);
  kick(context.mix, time, { gain }, tone);
}

/** Acorde para guitarra o ukelele: seis cuerdas dentro de un registro cómodo. */
function guitarVoicing(chord: readonly number[], low: number): number[] {
  const root = chord[0] as number;
  let base = root;
  while (base > low + 11) base -= 12;
  while (base < low) base += 12;
  const third = (chord[1] as number) - root;
  const fifth = (chord[2] as number) - root;
  return [base, base + fifth, base + 12, base + 12 + third, base + 12 + fifth, base + 24];
}

function strum(context: BarContext, beats: number, chord: readonly number[], down: boolean, gain: number, brightness: number, low: number): void {
  const voicing = guitarVoicing(chord, low);
  const order = down ? voicing : [...voicing].reverse().slice(0, 4);
  const spacing = down ? 0.012 : 0.009;
  order.forEach((note, index) => pluck(context.mix, context.at(beats) + index * spacing, note, { gain: gain * (down ? 1 : 0.7), pan: (index - 2.5) * 0.12, send: 0.25 }, brightness, 1.4));
}

/** Melodía de dos compases: notas del acorde en las posiciones del motivo (en corcheas). */
function melody(context: BarContext, play: (beats: number, note: number, length: number) => void, octave = 12): void {
  const half = context.index % 2;
  context.motif.forEach((slot, n) => {
    if (slot < 0) return;
    const position = n / 2;
    if (Math.floor(position / 4) !== half && context.motif.length > 8) return;
    const local = context.motif.length > 8 ? position - half * 4 : position;
    if (local < 0 || local >= 4) return;
    const tone = context.chord[slot % context.chord.length] as number;
    play(local, tone + octave + (slot >= context.chord.length ? 12 : 0), context.beat * 0.45);
  });
}

const STYLES: Record<MusicStyle, Style> = {
  energetico: {
    bpm: 128,
    key: 52,
    progression: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]],
    swing: 0,
    room: 0.55,
    wet: 0.22,
    bar: (c) => {
      for (let b = 0; b < 4; b += 1) {
        if (drums(c)) addKick(c, b, 0.9);
        hat(c.mix, c.at(b + 0.5), { gain: 0.12, pan: 0.3 }, true);
        hat(c.mix, c.at(b), { gain: 0.07, pan: 0.3 });
      }
      if (drums(c)) {
        snare(c.mix, c.at(1), { gain: 0.45, send: 0.15 });
        clap(c.mix, c.at(3), { gain: 0.35, send: 0.2 });
        snare(c.mix, c.at(3), { gain: 0.3 });
      }
      for (let e = 0; e < 8; e += 1) bass(c.mix, c.at(e / 2), c.beat * 0.42, c.root, { gain: 0.42 }, 0.8);
      pad(c.mix, c.start, c.beat * 4, c.chord, { gain: 0.5, send: 0.35 }, 2400, 0.04);
      for (let s = 0; s < 16; s += 1) pluck(c.mix, c.at(s / 4), (c.chord[s % 3] as number) + 12 + (s % 8 >= 6 ? 12 : 0), { gain: 0.16, pan: s % 2 ? 0.4 : -0.4, send: 0.3 }, 0.6, 0.5);
      if (c.level >= 1) melody(c, (beats, note, length) => lead(c.mix, c.at(beats), length, note + 12, { gain: 0.14, send: 0.3 }, 'square', 3200, 1));
      if (c.index % 4 === 3 && c.index < c.bars - 1) riser(c.mix, c.start + c.beat * 2, c.beat * 2, { gain: 0.1 });
    },
  },
  tranquilo: {
    bpm: 72,
    key: 48,
    progression: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]],
    swing: 0,
    room: 0.75,
    wet: 0.32,
    bar: (c) => {
      piano(c.mix, c.at(0), c.root, { gain: 0.32, pan: -0.2 }, 3.5);
      const arp = [c.chord[0], c.chord[1], c.chord[2], (c.chord[0] as number) + 12, c.chord[2], c.chord[1], (c.chord[0] as number) + 12, (c.chord[1] as number) + 12];
      arp.forEach((note, e) => piano(c.mix, c.at(e / 2), (note as number) + 12, { gain: 0.15, pan: 0.15 }, 2));
      pad(c.mix, c.start, c.beat * 4, c.chord, { gain: 0.22, send: 0.5 }, 900, 1);
      if (c.level >= 1) melody(c, (beats, note) => piano(c.mix, c.at(beats), note + 12, { gain: 0.2, pan: 0.1 }, 2.4));
    },
    ending: (c) => {
      piano(c.mix, c.start, c.root, { gain: 0.3 }, 3);
      c.chord.forEach((note, n) => piano(c.mix, c.start + n * 0.06, note + 12, { gain: 0.16 }, 3));
    },
  },
  corporativo: {
    bpm: 112,
    key: 55,
    progression: [[5, 9, 12], [0, 4, 7], [7, 11, 14], [9, 12, 16]],
    swing: 0,
    room: 0.5,
    wet: 0.2,
    bar: (c) => {
      if (drums(c)) {
        addKick(c, 0, 0.75);
        addKick(c, 2, 0.75);
        addKick(c, 2.5, 0.45);
        clap(c.mix, c.at(1), { gain: 0.35, send: 0.15 });
        clap(c.mix, c.at(3), { gain: 0.35, send: 0.15 });
      }
      for (let s = 0; s < 16; s += 1) shaker(c.mix, c.at(s / 4), { gain: s % 2 ? 0.05 : 0.08, pan: 0.35 });
      for (let e = 0; e < 8; e += 1) bass(c.mix, c.at(e / 2), c.beat * 0.4, c.root + (e === 3 || e === 7 ? 12 : 0), { gain: 0.35 }, 0.5);
      [0, 3, 6, 8, 10, 13].forEach((s, n) => pluck(c.mix, c.at(s / 4), (c.chord[n % 3] as number) + 12, { gain: 0.22, pan: n % 2 ? 0.3 : -0.3, send: 0.2 }, 0.3, 0.7));
      pad(c.mix, c.start, c.beat * 4, c.chord, { gain: 0.2, send: 0.3 }, 1600, 0.2);
      if (c.level >= 1) melody(c, (beats, note) => bell(c.mix, c.at(beats), note + 12, { gain: 0.16, pan: 0.2 }, 1.5));
    },
  },
  epico: {
    bpm: 90,
    key: 50,
    progression: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]],
    swing: 0,
    room: 0.9,
    wet: 0.38,
    bar: (c) => {
      strings(c.mix, c.start, c.beat * 4, [...c.chord, (c.chord[0] as number) + 12], { gain: 0.55, send: 0.6 });
      for (let e = 0; e < 8; e += 1) bass(c.mix, c.at(e / 2), c.beat * 0.45, c.root, { gain: 0.3, send: 0.2 }, 0.35);
      if (drums(c)) {
        tom(c.mix, c.at(0), { gain: 0.85, send: 0.4 }, 55);
        tom(c.mix, c.at(1.5), { gain: 0.5, send: 0.4 }, 70);
        tom(c.mix, c.at(2), { gain: 0.75, send: 0.4 }, 55);
        tom(c.mix, c.at(3), { gain: 0.5, send: 0.4 }, 82);
        tom(c.mix, c.at(3.5), { gain: 0.55, send: 0.4 }, 70);
        lead(c.mix, c.at(0), c.beat * 1.2, c.root + 12, { gain: 0.22, send: 0.5 }, 'saw', 1500);
        lead(c.mix, c.at(0), c.beat * 1.2, (c.chord[2] as number) - 12, { gain: 0.16, send: 0.5 }, 'saw', 1500);
      }
      if (c.index % 4 === 3 && c.index < c.bars - 1) riser(c.mix, c.start, c.beat * 4, { gain: 0.12 });
    },
    ending: (c) => {
      tom(c.mix, c.start, { gain: 0.9, send: 0.5 }, 50);
      strings(c.mix, c.start, 2, c.chord, { gain: 0.5 });
    },
  },
  lofi: {
    bpm: 78,
    key: 53,
    progression: [[2, 5, 9, 12], [7, 11, 14, 17], [0, 4, 7, 11], [9, 12, 16, 19]],
    swing: 0.16,
    room: 0.5,
    wet: 0.2,
    lowpass: 5200,
    bar: (c) => {
      [0, 1.5, 2.75].forEach((b, n) => c.chord.forEach((note) => epiano(c.mix, c.at(b) + n * 0.004, n === 1 ? c.beat * 0.8 : c.beat * 1.2, note, { gain: n === 0 ? 0.16 : 0.11, pan: -0.1 }, 0.25)));
      if (drums(c)) {
        addKick(c, 0, 0.7, 0.9);
        addKick(c, 1.75, 0.5, 0.9);
        addKick(c, 2.5, 0.6, 0.9);
        snare(c.mix, c.at(1), { gain: 0.32, send: 0.1 }, 24);
        snare(c.mix, c.at(3), { gain: 0.32, send: 0.1 }, 24);
      }
      for (let e = 0; e < 8; e += 1) hat(c.mix, c.at(e / 2), { gain: e % 2 ? 0.05 : 0.08, pan: 0.25 });
      softBass(c.mix, c.at(0), c.beat * 1.4, c.root, { gain: 0.42 });
      softBass(c.mix, c.at(2.5), c.beat * 1.2, c.root, { gain: 0.38 });
      vinyl(c.mix, c.start, c.beat * 4, { gain: 0.5 }, 9000 + c.index);
      if (c.level >= 1 && c.index % 2 === 1) melody(c, (beats, note) => epiano(c.mix, c.at(beats), c.beat * 0.5, note + 12, { gain: 0.1, pan: 0.2 }, 0.2));
    },
  },
  electronico: {
    bpm: 124,
    key: 45,
    progression: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]],
    swing: 0,
    room: 0.5,
    wet: 0.2,
    pump: true,
    bar: (c) => {
      for (let b = 0; b < 4; b += 1) {
        if (drums(c)) addKick(c, b, 0.95);
        hat(c.mix, c.at(b + 0.5), { gain: 0.13, pan: -0.2 }, true);
        hat(c.mix, c.at(b + 0.25), { gain: 0.05, pan: 0.3 });
        hat(c.mix, c.at(b + 0.75), { gain: 0.05, pan: 0.3 });
        bass(c.mix, c.at(b + 0.5), c.beat * 0.4, c.root, { gain: 0.48, pump: true }, 0.9);
      }
      if (drums(c)) {
        clap(c.mix, c.at(1), { gain: 0.38, send: 0.2 });
        clap(c.mix, c.at(3), { gain: 0.38, send: 0.2 });
      }
      pad(c.mix, c.start, c.beat * 4, c.chord, { gain: 0.45, send: 0.3, pump: true }, 2000, 0.02);
      for (let s = 0; s < 16; s += 1) lead(c.mix, c.at(s / 4), c.beat * 0.2, (c.chord[(s * 2) % 3] as number) + 12 + (s % 4 === 3 ? 12 : 0), { gain: 0.12, pan: s % 2 ? 0.35 : -0.35, send: 0.3, pump: true }, 'saw', 2800);
    },
  },
  hiphop: {
    bpm: 90,
    key: 50,
    progression: [[0, 3, 7], [5, 8, 12], [8, 12, 15], [7, 11, 14]],
    swing: 0.12,
    room: 0.45,
    wet: 0.18,
    bar: (c) => {
      if (drums(c)) {
        addKick(c, 0, 0.85);
        addKick(c, 0.75, 0.6);
        addKick(c, 2.5, 0.8);
        snare(c.mix, c.at(1), { gain: 0.42, send: 0.12 }, 20);
        snare(c.mix, c.at(3), { gain: 0.42, send: 0.12 }, 20);
        sub808(c.mix, c.at(0), c.beat * 0.7, c.root - 12, { gain: 0.6 });
        sub808(c.mix, c.at(2.5), c.beat * 1.3, c.root - 12, { gain: 0.55 });
      }
      for (let s = 0; s < 16; s += 1) hat(c.mix, c.at(s / 4), { gain: s % 2 ? 0.04 : 0.08, pan: 0.25 });
      pad(c.mix, c.start, c.beat * 4, c.chord, { gain: 0.2, send: 0.35 }, 1100, 0.3);
      melody(c, (beats, note) => bell(c.mix, c.at(beats), note + 12, { gain: 0.14, pan: -0.25, send: 0.35 }, 1.4));
    },
  },
  synthwave: {
    bpm: 100,
    key: 45,
    progression: [[8, 12, 15], [10, 14, 17], [0, 3, 7], [0, 3, 7]],
    swing: 0,
    room: 0.8,
    wet: 0.3,
    bar: (c) => {
      if (drums(c)) {
        addKick(c, 0, 0.85);
        addKick(c, 2, 0.85);
        snare(c.mix, c.at(1), { gain: 0.45, send: 0.65 }, 14);
        snare(c.mix, c.at(3), { gain: 0.45, send: 0.65 }, 14);
      }
      for (let e = 0; e < 8; e += 1) {
        hat(c.mix, c.at(e / 2), { gain: 0.07, pan: 0.3 });
        bass(c.mix, c.at(e / 2), c.beat * 0.4, c.root + (e % 2 ? 12 : 0), { gain: 0.38 }, 0.7);
      }
      for (let s = 0; s < 16; s += 1) lead(c.mix, c.at(s / 4), c.beat * 0.22, (c.chord[s % 3] as number) + 12 + (s % 6 >= 3 ? 12 : 0), { gain: 0.1, pan: s % 2 ? 0.4 : -0.4, send: 0.35 }, 'saw', 3000);
      pad(c.mix, c.start, c.beat * 4, c.chord, { gain: 0.35, send: 0.5 }, 1600, 0.3);
      if (c.level >= 1) melody(c, (beats, note, length) => lead(c.mix, c.at(beats), length * 1.6, note + 12, { gain: 0.15, send: 0.45 }, 'square', 2600, 1));
    },
  },
  acustico: {
    bpm: 100,
    key: 52,
    progression: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]],
    swing: 0.05,
    room: 0.5,
    wet: 0.2,
    bar: (c) => {
      [[0, true], [1, true], [1.5, false], [2.5, false], [3, true], [3.5, false]].forEach(([b, down]) => strum(c, b as number, c.chord, down as boolean, 0.28, 0.45, 40));
      if (drums(c)) {
        addKick(c, 0, 0.5);
        addKick(c, 2, 0.5);
        snare(c.mix, c.at(1), { gain: 0.18, send: 0.1 }, 30);
        snare(c.mix, c.at(3), { gain: 0.18, send: 0.1 }, 30);
      }
      for (let e = 0; e < 8; e += 1) shaker(c.mix, c.at(e / 2), { gain: e % 2 ? 0.05 : 0.08, pan: -0.3 });
      softBass(c.mix, c.at(0), c.beat * 1.6, c.root, { gain: 0.4 });
      softBass(c.mix, c.at(2), c.beat * 1.6, c.root + 7, { gain: 0.32 });
    },
    ending: (c) => strum(c, 0, c.chord, true, 0.3, 0.45, 40),
  },
  suspenso: {
    bpm: 80,
    key: 45,
    progression: [[0, 3, 7], [0, 3, 7], [1, 5, 8], [7, 11, 14]],
    swing: 0,
    room: 0.9,
    wet: 0.35,
    bar: (c) => {
      drone(c.mix, c.start, c.beat * 4, c.root - 12, { gain: 0.35, send: 0.5 });
      for (let e = 0; e < 8; e += 1) bass(c.mix, c.at(e / 2), c.beat * 0.3, c.root, { gain: 0.2 + (e % 2 ? 0 : 0.06), send: 0.3 }, 0.25);
      pad(c.mix, c.start, c.beat * 4, c.chord, { gain: 0.2, send: 0.6 }, 700, 0.8);
      for (let n = 0; n < 2; n += 1) {
        const slot = Math.floor(c.rand() * 16);
        bell(c.mix, c.at(slot / 4), (c.chord[Math.floor(c.rand() * 3)] as number) + 24, { gain: 0.1, pan: c.rand() - 0.5, send: 0.7 }, 2.5);
      }
      if (drums(c) && c.index % 2 === 0) tom(c.mix, c.at(0), { gain: 0.6, send: 0.5 }, 48);
    },
  },
  alegre: {
    bpm: 120,
    key: 53,
    progression: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [5, 9, 12]],
    swing: 0,
    room: 0.45,
    wet: 0.18,
    bar: (c) => {
      [[0, true], [1, true], [1.5, false], [2.5, false], [3, true], [3.5, false]].forEach(([b, down]) => strum(c, b as number, c.chord, down as boolean, 0.2, 0.75, 55));
      if (drums(c)) {
        addKick(c, 0, 0.55);
        addKick(c, 2, 0.55);
        clap(c.mix, c.at(1), { gain: 0.3, send: 0.12 });
        clap(c.mix, c.at(3), { gain: 0.3, send: 0.12 });
      }
      softBass(c.mix, c.at(0), c.beat * 0.9, c.root, { gain: 0.4 });
      softBass(c.mix, c.at(2), c.beat * 0.9, c.root + 7, { gain: 0.34 });
      if (c.level >= 1) melody(c, (beats, note) => bell(c.mix, c.at(beats), note + 24, { gain: 0.13, pan: 0.25, send: 0.3 }, 1.2));
    },
  },
  ambiental: {
    bpm: 60,
    key: 48,
    progression: [[0, 4, 7, 14], [5, 9, 12, 16], [9, 12, 16, 23], [7, 11, 14, 21]],
    swing: 0,
    room: 0.95,
    wet: 0.45,
    bar: (c) => {
      pad(c.mix, c.start, c.beat * 4, c.chord, { gain: 0.42, send: 0.7 }, 1200, 1.6);
      softBass(c.mix, c.start, c.beat * 4, c.root, { gain: 0.18 });
      for (let n = 0; n < 3; n += 1) {
        const slot = Math.floor(c.rand() * 8);
        bell(c.mix, c.at(slot / 2), (c.chord[Math.floor(c.rand() * c.chord.length)] as number) + 24, { gain: 0.08, pan: c.rand() * 1.2 - 0.6, send: 0.8 }, 3);
      }
      if (c.index % 2 === 0) piano(c.mix, c.at(0), (c.chord[1] as number) + 12, { gain: 0.12, send: 0.6 }, 3.5);
    },
  },
};

/** Compases, tempo y duración real de un pedido. */
export function musicPlan(style: MusicStyle, seconds: number, loop: boolean): { bpm: number; bars: number; barSeconds: number; seconds: number } {
  const definition = STYLES[style];
  const barSeconds = (60 / definition.bpm) * 4;
  const wanted = Math.min(MAX_MUSIC_S, Math.max(MIN_MUSIC_S, seconds));
  const room = loop ? wanted : Math.max(barSeconds, wanted - ENDING_S);
  let bars = Math.max(2, Math.round(room / barSeconds));
  // Un bucle de más de cuatro compases da la vuelta entera a los acordes.
  if (loop && bars >= 4) bars = Math.max(4, Math.round(bars / 4) * 4);
  while (bars * barSeconds + (loop ? 0 : ENDING_S) > MAX_MUSIC_S + 0.001 && bars > 2) bars -= loop && bars > 4 ? 4 : 1;
  return { bpm: definition.bpm, bars, barSeconds, seconds: bars * barSeconds + (loop ? 0 : ENDING_S) };
}

function motifFor(rand: () => number): number[] {
  // 16 corcheas (dos compases): −1 es silencio; si no, qué nota del acorde.
  const slots: number[] = [];
  for (let n = 0; n < 16; n += 1) {
    const strong = n % 4 === 0;
    slots.push(rand() < (strong ? 0.75 : 0.35) ? Math.floor(rand() * 4) : -1);
  }
  slots[0] = Math.floor(rand() * 3);
  return slots;
}

export function renderMusic(request: MusicRequest): RenderedAudio {
  const style = STYLES[request.style];
  const sr = request.sampleRate ?? MUSIC_RATE;
  const plan = musicPlan(request.style, request.seconds, request.loop);
  const beat = 60 / style.bpm;
  const body = plan.bars * plan.barSeconds;
  const tail = 4;
  const mix = new Mix(sr, body + (request.loop ? tail : ENDING_S + 0.5));
  const seedBase = MUSIC_STYLES.indexOf(request.style) * 1000 + (request.variant ?? 0) * 7919 + 17;
  const rand = rng(seedBase);
  const motif = motifFor(rng(seedBase + 1));
  const kicks: number[] = [];
  const intro = !request.loop && plan.bars >= 4;
  const context = (index: number, start: number): BarContext => {
    const chord = (style.progression[index % style.progression.length] as number[]).map((interval) => style.key + 12 + interval);
    const at = (beats: number) => {
      const sixteenth = Math.round(beats * 4);
      const swing = sixteenth % 2 === 1 ? style.swing * beat * 0.25 : sixteenth % 4 === 2 ? style.swing * beat * 0.3 : 0;
      return start + beats * beat + swing;
    };
    return { mix, start, beat, chord, root: (chord[0] as number) - 24, index, bars: plan.bars, level: intro && index === 0 ? 0.5 : 1, rand, at, kicks, motif };
  };
  for (let index = 0; index < plan.bars; index += 1) style.bar(context(index, index * plan.barSeconds));
  if (!request.loop) {
    const last = context(0, body);
    if (style.ending) style.ending(last);
    else {
      pad(mix, body, 1.5, last.chord, { gain: 0.45, send: 0.6 }, 1600, 0.03);
      if (style.bpm >= 100) kick(mix, body, { gain: 0.6 });
    }
  }

  // Bombeo: lo marcado baja con cada bombo y vuelve enseguida.
  if (style.pump && kicks.length > 0) {
    const sorted = [...kicks].sort((a, b) => a - b);
    let k = 0;
    for (let i = 0; i < mix.length; i += 1) {
      const t = i / sr;
      while (k + 1 < sorted.length && (sorted[k + 1] as number) <= t) k += 1;
      const since = t - (sorted[k] as number);
      const gain = since < 0 ? 1 : 1 - 0.6 * Math.exp(-since * 9);
      mix.left[i] = (mix.left[i] as number) + (mix.pumpLeft[i] as number) * gain;
      mix.right[i] = (mix.right[i] as number) + (mix.pumpRight[i] as number) * gain;
    }
  } else {
    for (let i = 0; i < mix.length; i += 1) {
      mix.left[i] = (mix.left[i] as number) + (mix.pumpLeft[i] as number);
      mix.right[i] = (mix.right[i] as number) + (mix.pumpRight[i] as number);
    }
  }
  const [wetLeft, wetRight] = reverb(mix.sendLeft, mix.sendRight, sr, style.room);
  let left = new Float32Array(mix.length);
  let right = new Float32Array(mix.length);
  const lowLeft = style.lowpass ? new Biquad('lowpass', sr, style.lowpass, 0.6) : null;
  const lowRight = style.lowpass ? new Biquad('lowpass', sr, style.lowpass, 0.6) : null;
  for (let i = 0; i < mix.length; i += 1) {
    let l = (mix.left[i] as number) + (wetLeft[i] as number) * style.wet * 6;
    let r = (mix.right[i] as number) + (wetRight[i] as number) * style.wet * 6;
    if (lowLeft && lowRight) {
      l = lowLeft.step(l);
      r = lowRight.step(r);
    }
    left[i] = l;
    right[i] = r;
  }
  const total = Math.round((request.loop ? body : body + ENDING_S) * sr);
  if (request.loop) {
    // Lo que suena después del final (colas de notas y de la reverberación) entra al principio.
    for (let i = total; i < mix.length; i += 1) {
      left[i - total] = (left[i - total] as number) + (left[i] as number);
      right[i - total] = (right[i - total] as number) + (right[i] as number);
    }
  }
  left = left.slice(0, total);
  right = right.slice(0, total);
  if (!request.loop) {
    // El acorde final se apaga del todo en el último segundo.
    const fade = Math.round(sr);
    for (let i = Math.max(0, total - fade); i < total; i += 1) {
      const k = (total - i) / fade;
      left[i] = (left[i] as number) * k;
      right[i] = (right[i] as number) * k;
    }
  }
  normalize([left, right], 0.89);
  const beats: number[] = [];
  for (let b = 0; b < plan.bars * 4; b += 1) beats.push(Math.round(b * beat * 1000));
  return { sampleRate: sr, channels: [left, right], beats, bpm: style.bpm, bars: plan.bars };
}

/** Lleva el pico a `peak` con una saturación suave en lo que sobresale. */
export function normalize(channels: Float32Array[], peak: number): void {
  let max = 0;
  for (const channel of channels) for (let i = 0; i < channel.length; i += 1) max = Math.max(max, Math.abs(channel[i] as number));
  if (max === 0) return;
  // Se sube el conjunto y lo que pasaría de 1 se dobla con suavidad (sin recortes duros).
  const gain = (peak * 1.15) / max;
  for (const channel of channels) {
    for (let i = 0; i < channel.length; i += 1) channel[i] = Math.max(-peak, Math.min(peak, soft((channel[i] as number) * gain, 1.1) * peak));
  }
}
