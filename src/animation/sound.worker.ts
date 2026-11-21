// Worker que fabrica la música y los efectos de sonido propios (mejora, bloque 7): así la interfaz
// no se congela mientras se calculan unos segundos o minutos de audio.
import { renderMusic, type MusicRequest, type RenderedAudio } from '../core/audio/music';
import { renderSfx, type SfxId } from '../core/audio/sfx';

export type SoundJob = { id: number; kind: 'music'; request: MusicRequest } | { id: number; kind: 'sfx'; sfx: SfxId; sampleRate?: number };
export type SoundReply = { id: number; ok: true; audio: RenderedAudio } | { id: number; ok: false; error: string };

interface WorkerScope {
  postMessage: (message: SoundReply, transfer?: Transferable[]) => void;
  onmessage: ((event: MessageEvent<SoundJob>) => void) | null;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  const job = event.data;
  try {
    const audio = job.kind === 'music' ? renderMusic(job.request) : renderSfx(job.sfx, job.sampleRate);
    scope.postMessage({ id: job.id, ok: true, audio }, audio.channels.map((channel) => channel.buffer));
  } catch (error) {
    scope.postMessage({ id: job.id, ok: false, error: String(error) });
  }
};
