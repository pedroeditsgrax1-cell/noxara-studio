// Voz automática en español (versión 1.2.2): escribe un texto y una voz lo lee. La voz (63 MB) se
// descarga una sola vez, solo si la persona acepta, y todo se genera en esta computadora.
// Los textos viven aquí y no en i18n para que la función se agregue sin tocar archivos grandes.
import { Download, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { deleteModel, downloadModel } from '../../ai/model-store';
import { PIPER_ES_MODEL } from '../../ai/models';
import { MAX_TTS_CHARS, speak, voiceReady, type SpokenAudio } from '../../ai/tts-client';
import { normalize } from '../../core/audio/voice';
import { insertGeneratedAudio } from '../../state/editor/pro';
import { toastError, toastSuccess } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { formatBytes } from '../../ui/format';

const COPY = {
  title: 'Voz automática',
  lead: 'Escribe un texto y una voz en español de México lo lee. Se crea en tu computadora: el texto no sale a internet.',
  needVoice: (size: string) =>
    `Para usarla, descarga una vez la voz «ald» (${size}, licencia MIT). Se guarda en este navegador y después funciona sin internet.`,
  download: 'Descargar la voz',
  downloading: (percent: number) => `Descargando… ${percent}%`,
  placeholder: 'Hola, bienvenidos a mi tienda. Hoy les enseño las cartas nuevas.',
  speed: 'Velocidad',
  speeds: [
    { value: 0.85, label: 'Lenta' },
    { value: 1, label: 'Normal' },
    { value: 1.15, label: 'Rápida' },
  ],
  listen: 'Escuchar',
  stop: 'Detener',
  making: (done: number, total: number) => `Creando la voz… ${done} de ${total}`,
  insert: 'Poner en el video',
  remove: 'Borrar la voz descargada',
  removed: 'Voz borrada de este navegador.',
  name: (text: string) => `Voz: ${text.slice(0, 28)}${text.length > 28 ? '…' : ''}`,
  inserted: 'La voz quedó en la línea de tiempo, donde está el cabezal.',
};

export function TtsSection({ disabled }: { disabled: boolean }) {
  const [ready, setReady] = useState<boolean | null>(null);
  const [download, setDownload] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [speed, setSpeed] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const cache = useRef<{ key: string; audio: SpokenAudio } | null>(null);
  const player = useRef<{ context: AudioContext; source: AudioBufferSourceNode } | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    void voiceReady().then(setReady);
    return () => {
      abort.current?.abort();
      void player.current?.context.close();
    };
  }, []);

  const fetchVoice = async () => {
    const controller = new AbortController();
    abort.current = controller;
    setDownload(0);
    try {
      await downloadModel(PIPER_ES_MODEL, (received, total) => setDownload(Math.round((received / total) * 100)), controller.signal);
      setReady(true);
    } catch (error) {
      if (!controller.signal.aborted) toastError(error);
    } finally {
      setDownload(null);
      abort.current = null;
    }
  };

  const generate = async (): Promise<SpokenAudio | null> => {
    const key = `${speed}|${text.trim()}`;
    if (cache.current?.key === key) return cache.current.audio;
    setBusy(COPY.making(0, 1));
    try {
      const audio = await speak(text, speed, (done, total) => setBusy(COPY.making(done, total)));
      const result = { ...audio, samples: normalize(audio.samples) };
      cache.current = { key, audio: result };
      return result;
    } catch (error) {
      toastError(error);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const stop = () => {
    void player.current?.context.close();
    player.current = null;
    setPlaying(false);
  };

  const listen = async () => {
    if (playing) return stop();
    const audio = await generate();
    if (!audio) return;
    const context = new AudioContext();
    const buffer = context.createBuffer(1, audio.samples.length, audio.sampleRate);
    buffer.copyToChannel(new Float32Array(audio.samples), 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = stop;
    player.current = { context, source };
    source.start();
    setPlaying(true);
  };

  const insert = async () => {
    stop();
    const audio = await generate();
    if (!audio) return;
    setBusy(COPY.insert);
    try {
      const id = await insertGeneratedAudio({ sampleRate: audio.sampleRate, channels: [audio.samples], beats: [], bpm: 0, bars: 0 }, COPY.name(text.trim()), { atPlayhead: true, volume: 1 });
      if (id) toastSuccess(COPY.inserted);
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    try {
      await deleteModel(PIPER_ES_MODEL);
      cache.current = null;
      setReady(false);
      toastSuccess(COPY.removed);
    } catch (error) {
      toastError(error);
    }
  };

  return (
    <section className="grid gap-2 border-b border-line pb-3" data-voz-automatica="">
      <p className="text-sm font-semibold">{COPY.title}</p>
      <p className="text-xs text-soft">{COPY.lead}</p>
      {ready === false && (
        <>
          <p className="text-xs">{COPY.needVoice(formatBytes(PIPER_ES_MODEL.size))}</p>
          <Button disabled={download !== null} onClick={() => void fetchVoice()}>
            <Download size={15} aria-hidden />
            {download === null ? COPY.download : COPY.downloading(download)}
          </Button>
        </>
      )}
      {ready && (
        <>
          <textarea
            className="min-h-24 w-full border border-control bg-ground p-2 text-sm"
            placeholder={COPY.placeholder}
            maxLength={MAX_TTS_CHARS}
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-label={COPY.title}
          />
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label={COPY.speed}>
            <span className="mr-1 text-xs text-muted">{COPY.speed}</span>
            {COPY.speeds.map((option) => (
              <button key={option.value} type="button" className="chip" aria-pressed={speed === option.value} onClick={() => setSpeed(option.value)}>
                {option.label}
              </button>
            ))}
          </div>
          {busy && (
            <p role="status" className="text-xs text-soft">
              {busy}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={text.trim() === '' || busy !== null} onClick={() => void listen()}>
              {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
              {playing ? COPY.stop : COPY.listen}
            </Button>
            <Button variant="primary" disabled={disabled || text.trim() === '' || busy !== null} onClick={() => void insert()}>
              {COPY.insert}
            </Button>
          </div>
          <button type="button" className="justify-self-start text-xs text-muted underline" onClick={() => void remove()}>
            {COPY.remove}
          </button>
        </>
      )}
    </section>
  );
}
