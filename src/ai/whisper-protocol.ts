// Mensajes entre la app y el Worker de reconocimiento de voz (mejora, bloque 7).
import type { SpeechSegment } from '../core/speech/whisper';
import type { SpeechQuality } from './models';
import type { AiBackend } from './protocol';

export interface WhisperRunRequest {
  type: 'run';
  id: number;
  /** Sonido mono a 16 kHz. */
  audio: Float32Array;
  quality: SpeechQuality;
  language: string;
}

export type WhisperErrorCode = 'ai-no-model' | 'ai-bad-speech-model' | 'ai-failed' | 'upscale-memory';

export type WhisperResponse =
  | { type: 'stage'; id: number; stage: 'model' | 'listen'; backend: AiBackend | null }
  | { type: 'progress'; id: number; done: number; total: number; segments: number }
  | { type: 'done'; id: number; segments: SpeechSegment[]; backend: AiBackend; ms: number; fellBack: boolean }
  | { type: 'error'; id: number; code: WhisperErrorCode; detail: string };
