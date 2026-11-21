// Subtítulos automáticos (mejora, bloque 7): escucha el sonido de la página con Whisper en un
// Worker, en el equipo, y pone los subtítulos editables con sus tiempos en la pista de subtítulos.
// Dos calidades, español por defecto, otros idiomas, progreso y cancelar.
import { Captions, Download, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AudioSources } from '../../animation/audio';
import { WhisperClient, type WhisperProgress } from '../../ai/whisper-client';
import { SPEECH_PARTS, speechBytes, type SpeechQuality } from '../../ai/models';
import { mixAudio } from '../../core/animation/media';
import { buildTimeline, formatTime } from '../../core/animation/timeline';
import { timelineAudioItems } from '../../core/animation/media';
import { pageDuration } from '../../core/document/model';
import { NoxaraError } from '../../core/errors';
import { WHISPER_RATE } from '../../core/speech/mel';
import { SPEECH_LANGUAGES, captionsFromSegments, wordHighlightCues } from '../../core/speech/whisper';
import { t } from '../../i18n/es-MX';
import { currentPage, useEditor } from '../../state/editor/store';
import { addCaptions, type CaptionCue } from '../../state/editor/video';
import { errorMessage, toastSuccess } from '../../state/toasts';
import { getAsset } from '../../storage/assets';
import { Button } from '../../ui/Button';
import { formatBytes } from '../../ui/format';
import { SmallSelect } from '../editor/panels/fields';
import { SpeechModelDialog, useSpeechModel } from './SpeechModelDialog';

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

/** Sonido de la página (sin la música marcada con ducking), mono a 16 kHz. */
async function pageSpeechAudio(): Promise<Float32Array> {
  const state = useEditor.getState();
  const doc = state.doc;
  const page = currentPage(state);
  if (!doc || !page) throw new NoxaraError('speech-no-audio');
  const index = doc.pages.findIndex((item) => item.id === page.id);
  const items = timelineAudioItems(doc, buildTimeline(doc, [index])).filter((item) => item.duck === undefined);
  if (items.length === 0) throw new NoxaraError('speech-no-audio');
  const sources = await new AudioSources(loadAsset).decodedFor(items, WHISPER_RATE);
  const playable = items.filter((item) => sources.has(item.src));
  if (playable.length === 0) throw new NoxaraError('speech-no-audio');
  return mixAudio(playable, sources, 0, pageDuration(page), WHISPER_RATE, 1)[0] as Float32Array;
}

export default function AutoSubtitles() {
  const readOnly = useEditor((state) => state.readOnly);
  const [quality, setQuality] = useState<SpeechQuality>('fast');
  const [language, setLanguage] = useState('es');
  const [wordByWord, setWordByWord] = useState(false);
  const [replace, setReplace] = useState(true);
  const [stored, refresh] = useSpeechModel(quality);
  const [consent, setConsent] = useState(false);
  const [progress, setProgress] = useState<WhisperProgress | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const client = useRef<WhisperClient | null>(null);
  useEffect(() => () => client.current?.dispose(), []);
  const ready = stored === SPEECH_PARTS.length;
  const running = preparing || progress !== null;

  const run = async () => {
    setError(null);
    setPreparing(true);
    try {
      const audio = await pageSpeechAudio();
      setPreparing(false);
      client.current ??= new WhisperClient();
      setProgress({ stage: 'model', backend: null, done: 0, total: (audio.length / WHISPER_RATE) * 1000, segments: 0 });
      const result = await client.current.run(audio, quality, language, setProgress);
      const captions = captionsFromSegments(result.segments);
      if (captions.length === 0) {
        setError(t.pro.noSpeech);
        return;
      }
      const cues: CaptionCue[] = wordByWord ? captions.flatMap((caption) => wordHighlightCues(caption)) : captions.map(({ start, end, text }) => ({ start, end, text }));
      const added = addCaptions(cues, replace);
      toastSuccess(t.pro.done(added, `${Math.max(1, Math.round(result.ms / 1000))} s`));
    } catch (problem) {
      if (!(problem instanceof NoxaraError && problem.code === 'speech-cancelled')) setError(errorMessage(problem));
    } finally {
      setPreparing(false);
      setProgress(null);
    }
  };

  return (
    <div className="mt-2 grid gap-3 text-sm" data-subtitulos-automaticos="">
      <p className="text-xs text-soft">{t.pro.autoReady}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <SmallSelect label={t.pro.quality} value={quality} disabled={running} options={(['fast', 'precise'] as const).map((value) => ({ value, label: `${t.pro.qualities[value]} · ${formatBytes(speechBytes(value))}` }))} onChange={(value) => setQuality(value as SpeechQuality)} />
        <SmallSelect label={t.pro.language} value={language} disabled={running} options={SPEECH_LANGUAGES.map((code) => ({ value: code, label: t.pro.languages[code] ?? code }))} onChange={setLanguage} />
      </div>
      <p className="text-xs text-muted">{t.pro.qualityHints[quality](formatBytes(speechBytes(quality)))}</p>
      <label className="flex items-center gap-2 text-xs" title={t.pro.wordByWordHint}>
        <input type="checkbox" className="size-4 accent-accent" checked={wordByWord} disabled={running} onChange={(event) => setWordByWord(event.target.checked)} data-palabra-resaltada="" />
        {t.pro.wordByWord}
      </label>
      {wordByWord && <p className="text-xs text-soft">{t.pro.wordByWordHint}</p>}
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" className="size-4 accent-accent" checked={replace} disabled={running} onChange={(event) => setReplace(event.target.checked)} data-reemplazar-subtitulos="" />
        {t.pro.replaceOld}
      </label>
      <p className="text-xs text-muted" data-estado-modelo-voz={stored ?? ''}>
        {ready ? t.pro.modelReady(formatBytes(speechBytes(quality))) : t.pro.modelMissing}
      </p>
      <div className="flex flex-wrap gap-2">
        {!ready ? (
          <Button variant="primary" disabled={readOnly || running || stored === undefined} onClick={() => setConsent(true)} data-obtener-modelo-voz="">
            <Download size={15} aria-hidden />
            {t.pro.getModel}
          </Button>
        ) : running ? (
          <Button onClick={() => client.current?.cancel()} data-cancelar-subtitulos="">
            <X size={15} aria-hidden />
            {t.pro.cancel}
          </Button>
        ) : (
          <Button variant="primary" disabled={readOnly} onClick={() => void run()} data-crear-subtitulos="">
            <Captions size={15} aria-hidden />
            {t.pro.generate}
          </Button>
        )}
      </div>
      {preparing && <p role="status">{t.pro.extracting}</p>}
      {progress && (
        <div role="status" className="grid gap-1" data-progreso-subtitulos="">
          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((progress.done / Math.max(1, progress.total)) * 100)} aria-label={t.video.autoTitle} className="h-1.5 w-full bg-line">
            <div className="h-full bg-highlight" style={{ width: `${Math.max(1, (progress.done / Math.max(1, progress.total)) * 100)}%` }} />
          </div>
          <p className="text-xs tabular-nums">
            {progress.stage === 'model' ? t.pro.stageModel : t.pro.stageListen(formatTime(progress.done), formatTime(progress.total))}
            {progress.segments > 0 && ` · ${t.pro.found(progress.segments)}`}
          </p>
          {progress.backend && <p className="text-xs text-muted">{t.pro.backend[progress.backend]}</p>}
          {progress.backend === 'wasm' && <p className="text-xs text-muted">{t.pro.slowNote}</p>}
        </div>
      )}
      {error && (
        <p role="alert" className="text-soft" data-error-subtitulos="">
          {error}
        </p>
      )}
      {consent && (
        <SpeechModelDialog
          quality={quality}
          onClose={() => setConsent(false)}
          onReady={() => {
            refresh();
            setConsent(false);
          }}
        />
      )}
    </div>
  );
}
