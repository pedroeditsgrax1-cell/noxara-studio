// Grabar tu propia voz (versión 1.2.2): con el micrófono de la computadora, se escucha y se pone
// en la línea de tiempo como cualquier audio (WAV en la Biblioteca). Nada sale de tu equipo.
// Los textos viven aquí y no en i18n para que la función se agregue sin tocar archivos grandes.
import { Mic, Pause, Play, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { prepareVoice } from '../../core/audio/voice';
import { insertGeneratedAudio } from '../../state/editor/pro';
import { toastError, toastErrorText, toastSuccess } from '../../state/toasts';
import { Button } from '../../ui/Button';

const COPY = {
  title: 'Tu voz',
  lead: 'Graba una narración con tu micrófono y se agrega al video donde está el cabezal.',
  start: 'Grabar',
  stop: 'Detener',
  listen: 'Escuchar',
  pause: 'Pausa',
  insert: 'Poner en el video',
  discard: 'Borrar y volver a grabar',
  recording: (seconds: number) => `Grabando… ${formatTime(seconds)}`,
  ready: (seconds: number) => `Grabación de ${formatTime(seconds)}.`,
  denied: 'No hay permiso para usar el micrófono. Permítelo en el candado de la barra de direcciones (o en la configuración de Windows) y vuelve a intentar.',
  noMic: 'No encuentro un micrófono conectado.',
  empty: 'No se escuchó nada. Revisa que el micrófono esté conectado y no esté en silencio.',
  name: (count: number) => `Mi voz ${count}`,
  inserted: (name: string) => `«${name}» quedó en la línea de tiempo.`,
  limit: 'Se detuvo a los 10 minutos (lo máximo por grabación).',
};

const MAX_SECONDS = 600;
let takes = 0;

function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

interface Take {
  blob: Blob;
  url: string;
  seconds: number;
}

export function VoiceRecorder({ disabled }: { disabled: boolean }) {
  const [state, setState] = useState<'idle' | 'recording' | 'ready' | 'working'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [playing, setPlaying] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<number | null>(null);

  const stopTracks = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  };

  useEffect(
    () => () => {
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stopTracks();
      player.current?.pause();
    },
    [],
  );
  useEffect(() => () => {
    if (take) URL.revokeObjectURL(take.url);
  }, [take]);

  const start = async () => {
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      stream.current = media;
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(media);
      recorder.current = rec;
      const began = performance.now();
      rec.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      rec.onstop = () => {
        stopTracks();
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        setTake({ blob, url: URL.createObjectURL(blob), seconds: (performance.now() - began) / 1000 });
        setState('ready');
      };
      rec.start(250);
      setElapsed(0);
      setState('recording');
      timer.current = window.setInterval(() => {
        const seconds = (performance.now() - began) / 1000;
        setElapsed(seconds);
        if (seconds >= MAX_SECONDS && rec.state === 'recording') {
          rec.stop();
          toastErrorText(COPY.limit);
        }
      }, 250);
    } catch (error) {
      stopTracks();
      const name = error instanceof DOMException ? error.name : '';
      toastErrorText(name === 'NotFoundError' ? COPY.noMic : COPY.denied);
    }
  };

  const stop = () => recorder.current?.state === 'recording' && recorder.current.stop();

  const toggleListen = () => {
    if (!take) return;
    if (playing) {
      player.current?.pause();
      setPlaying(false);
      return;
    }
    const audio = new Audio(take.url);
    player.current = audio;
    audio.onended = () => setPlaying(false);
    void audio.play().then(() => setPlaying(true));
  };

  const discard = () => {
    player.current?.pause();
    setPlaying(false);
    setTake(null);
    setState('idle');
  };

  const insert = async () => {
    if (!take) return;
    setState('working');
    player.current?.pause();
    setPlaying(false);
    const context = new AudioContext();
    try {
      const buffer = await context.decodeAudioData(await take.blob.arrayBuffer());
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
      const voice = prepareVoice(channels, buffer.sampleRate);
      if (voice.length === 0) {
        toastErrorText(COPY.empty);
        setState('ready');
        return;
      }
      takes += 1;
      const name = COPY.name(takes);
      const id = await insertGeneratedAudio({ sampleRate: buffer.sampleRate, channels: [voice], beats: [], bpm: 0, bars: 0 }, name, { atPlayhead: true, volume: 1 });
      if (id) toastSuccess(COPY.inserted(name));
      setTake(null);
      setState('idle');
    } catch (error) {
      toastError(error);
      setState('ready');
    } finally {
      void context.close();
    }
  };

  return (
    <section className="grid gap-2 border-b border-line pb-3" data-grabar-voz="">
      <p className="text-sm font-semibold">{COPY.title}</p>
      <p className="text-xs text-soft">{COPY.lead}</p>
      {state === 'idle' && (
        <Button disabled={disabled} onClick={() => void start()}>
          <Mic size={15} aria-hidden />
          {COPY.start}
        </Button>
      )}
      {state === 'recording' && (
        <>
          <p role="status" className="flex items-center gap-2 text-xs">
            <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-accent" />
            {COPY.recording(elapsed)}
          </p>
          <Button variant="primary" onClick={stop}>
            <Square size={15} aria-hidden />
            {COPY.stop}
          </Button>
        </>
      )}
      {(state === 'ready' || state === 'working') && take && (
        <>
          <p className="text-xs" role="status">
            {COPY.ready(take.seconds)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={toggleListen} disabled={state === 'working'}>
              {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
              {playing ? COPY.pause : COPY.listen}
            </Button>
            <Button variant="primary" disabled={disabled || state === 'working'} onClick={() => void insert()}>
              {COPY.insert}
            </Button>
          </div>
          <button type="button" className="panel-action" disabled={state === 'working'} onClick={discard}>
            <Trash2 size={15} aria-hidden />
            {COPY.discard}
          </button>
        </>
      )}
    </section>
  );
}
