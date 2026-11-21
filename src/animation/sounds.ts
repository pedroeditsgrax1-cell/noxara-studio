// Música y efectos de sonido propios en el navegador (mejora, bloque 7): los fabrica un Worker, se
// escuchan antes de insertarlos y se guardan como WAV en la biblioteca para ponerlos en una pista
// de audio (viajan en el .noxara y se exportan como cualquier audio).
import type { MusicRequest, RenderedAudio } from '../core/audio/music';
import { MUSIC_RATE } from '../core/audio/rate';
import type { SfxId } from '../core/audio/sfx';
import { encodeWav } from '../core/audio/wav';
import { NoxaraError } from '../core/errors';
import type { SoundJob, SoundReply } from './sound.worker';

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, { resolve: (audio: RenderedAudio) => void; reject: (reason: unknown) => void }>();

function ensureWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./sound.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (event: MessageEvent<SoundReply>) => {
    const entry = waiting.get(event.data.id);
    if (!entry) return;
    waiting.delete(event.data.id);
    if (event.data.ok) entry.resolve(event.data.audio);
    else entry.reject(new NoxaraError('music-failed'));
  };
  worker.onerror = () => {
    for (const entry of waiting.values()) entry.reject(new NoxaraError('music-failed'));
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

type JobInput = { kind: 'music'; request: MusicRequest } | { kind: 'sfx'; sfx: SfxId; sampleRate?: number };

function run(job: JobInput): Promise<RenderedAudio> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    ensureWorker().postMessage({ ...job, id } as SoundJob);
  });
}

/** Pistas y efectos ya calculados (los últimos 8), para escuchar e insertar sin repetir el cálculo. */
const cache = new Map<string, Promise<RenderedAudio>>();

function cached(key: string, make: () => Promise<RenderedAudio>): Promise<RenderedAudio> {
  let entry = cache.get(key);
  if (!entry) {
    entry = make();
    entry.catch(() => cache.delete(key));
    cache.set(key, entry);
    while (cache.size > 8) cache.delete(cache.keys().next().value as string);
  }
  return entry;
}

export function makeMusic(request: MusicRequest): Promise<RenderedAudio> {
  return cached(`m:${request.style}:${request.seconds}:${request.loop}:${request.variant ?? 0}`, () => run({ kind: 'music', request: { ...request, sampleRate: MUSIC_RATE } }));
}

export function makeSfx(id: SfxId): Promise<RenderedAudio> {
  return cached(`s:${id}`, () => run({ kind: 'sfx', sfx: id, sampleRate: MUSIC_RATE }));
}

export function wavFile(audio: RenderedAudio, name: string): File {
  const bytes = encodeWav(audio.channels, audio.sampleRate);
  return new File([bytes as BlobPart], `${name}.wav`, { type: 'audio/wav' });
}

/** Escucha un sonido (solo uno a la vez). */
let context: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;

export async function listen(audio: RenderedAudio, onEnd: () => void, seconds = 20): Promise<void> {
  stopListening();
  context ??= new AudioContext();
  if (context.state === 'suspended') await context.resume().catch(() => undefined);
  const frames = Math.min(audio.channels[0]?.length ?? 0, Math.round(seconds * audio.sampleRate));
  const buffer = context.createBuffer(audio.channels.length, Math.max(1, frames), audio.sampleRate);
  audio.channels.forEach((channel, index) => buffer.copyToChannel(channel.subarray(0, frames) as Float32Array<ArrayBuffer>, index));
  const source = context.createBufferSource();
  source.buffer = buffer;
  const gain = context.createGain();
  gain.gain.value = 0.9;
  source.connect(gain).connect(context.destination);
  source.onended = () => {
    if (playing === source) playing = null;
    onEnd();
  };
  source.start();
  playing = source;
}

export function stopListening(): void {
  if (!playing) return;
  const node = playing;
  playing = null;
  try {
    node.stop();
  } catch {
    // Ya había terminado.
  }
}
