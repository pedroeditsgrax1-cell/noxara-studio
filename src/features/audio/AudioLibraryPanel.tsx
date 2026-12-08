// Panel «Música y sonidos» (mejora, bloque 7): música propia de doce estilos y dieciséis efectos de
// sonido, todo creado por la app en el equipo. Se escucha antes y se inserta como clip de audio
// normal (WAV en la biblioteca, con sus golpes y, si se pide, ducking).
import { Music, Pause, Play, Plus, Shuffle, Volume2 } from 'lucide-react';
import { useEffect, useId, useState, type Dispatch, type SetStateAction } from 'react';
import { listen, makeMusic, makeSfx, stopListening } from '../../animation/sounds';
import { MAX_MUSIC_S, MIN_MUSIC_S, MUSIC_STYLES, musicPlan, type MusicStyle } from '../../core/audio/music';
import { SFX_IDS, type SfxId } from '../../core/audio/sfx';
import { pageDuration } from '../../core/document/model';
import { t } from '../../i18n/es-MX';
import { useAnimation } from '../../state/animation';
import { insertGeneratedAudio } from '../../state/editor/pro';
import { currentPage, useEditor } from '../../state/editor/store';
import { toastError, toastSuccess } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { NumberField } from '../editor/panels/fields';
import { VoiceRecorder } from './VoiceRecorder';
import { TtsSection } from './TtsSection';

type Tab = 'music' | 'sfx';
type Busy = { key: string; what: 'listen' | 'insert' } | null;

function useListening(): [string | null, Dispatch<SetStateAction<string | null>>] {
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => () => stopListening(), []);
  return [playing, setPlaying];
}

export default function AudioLibraryPanel() {
  const [tab, setTab] = useState<Tab>('music');
  const page = useEditor((state) => currentPage(state));
  const readOnly = useEditor((state) => state.readOnly);
  const pageSeconds = page ? Math.round(pageDuration(page) / 100) / 10 : 10;
  const [style, setStyle] = useState<MusicStyle>('energetico');
  const [seconds, setSeconds] = useState<number | null>(null);
  const [loop, setLoop] = useState(false);
  const [duck, setDuck] = useState(true);
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(1.5);
  const [variant, setVariant] = useState(0);
  const [busy, setBusy] = useState<Busy>(null);
  const [playing, setPlaying] = useListening();
  const tabsId = useId();
  const wanted = Math.min(MAX_MUSIC_S, Math.max(MIN_MUSIC_S, seconds ?? pageSeconds));
  const plan = musicPlan(style, wanted, loop);
  const request = { style, seconds: wanted, loop, variant };

  const play = async (key: string, make: () => Promise<Parameters<typeof listen>[0]>) => {
    if (playing === key) {
      stopListening();
      setPlaying(null);
      return;
    }
    setBusy({ key, what: 'listen' });
    try {
      const audio = await make();
      await listen(audio, () => setPlaying((current) => (current === key ? null : current)));
      setPlaying(key);
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(null);
    }
  };

  const insertMusic = async (atPlayhead: boolean) => {
    setBusy({ key: 'insert-music', what: 'insert' });
    try {
      const audio = await makeMusic(request);
      const name = t.pro.musicName(t.pro.styles[style], variant);
      const id = await insertGeneratedAudio(audio, name, { atPlayhead, duck, fadeIn: Math.round(fadeIn * 1000), fadeOut: loop ? 0 : Math.round(fadeOut * 1000), volume: 0.8 });
      if (id) toastSuccess(t.pro.inserted(name));
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(null);
    }
  };

  const insertSfx = async (id: SfxId) => {
    setBusy({ key: `sfx:${id}`, what: 'insert' });
    try {
      const audio = await makeSfx(id);
      const name = t.pro.sfxName(t.pro.sfx[id]);
      const clip = await insertGeneratedAudio(audio, name, { atPlayhead: true });
      if (clip) toastSuccess(t.pro.inserted(name));
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(null);
    }
  };

  const working = busy !== null;
  return (
    <div className="grid gap-3 p-3" data-panel-audio="">
      {/* Versión 1.2.2: grabar tu propia voz con el micrófono. */}
      <VoiceRecorder disabled={readOnly} />
      <TtsSection disabled={readOnly} />
      <p className="text-xs text-soft">{t.pro.audioIntro}</p>
      <div role="tablist" aria-label={t.pro.audioTitle} className="panel-tabs" id={tabsId}>
        {(['music', 'sfx'] as const).map((value) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} className={cn('panel-tab', tab === value && 'panel-tab-active')} onClick={() => setTab(value)} data-pestana-audio={value}>
            {t.pro.tabs[value]}
          </button>
        ))}
      </div>
      {busy && (
        <p role="status" className="text-xs text-soft" data-sonido-ocupado="">
          {t.pro.preparing}
        </p>
      )}
      {tab === 'music' ? (
        <>
          <div className="grid grid-cols-2 gap-2 border-b border-line pb-3">
            <p className="col-span-2 text-sm font-semibold" data-estilo-elegido="">{t.pro.styles[style]}</p>
            <div className="col-span-2">
              <NumberField label={t.pro.duration} value={wanted} min={MIN_MUSIC_S} max={MAX_MUSIC_S} digits={0} suffix={t.animation.seconds} onCommit={(value) => setSeconds(value)} />
              <button type="button" className="chip mt-1" onClick={() => setSeconds(null)} disabled={seconds === null}>
                {t.pro.durationVideo(`${pageSeconds} s`)}
              </button>
              <p className="mt-1 text-xs text-soft" data-duracion-real="">
                {t.pro.durationNote(`${Math.round(plan.seconds * 10) / 10} s`, plan.bpm)}
              </p>
            </div>
            <label className="col-span-2 flex items-center gap-2 text-xs" title={t.pro.loopHint}>
              <input type="checkbox" className="size-4 accent-accent" checked={loop} onChange={(event) => setLoop(event.target.checked)} data-musica-bucle="" />
              {t.pro.loop}
            </label>
            <NumberField label={t.pro.fadeIn} value={fadeIn} min={0} max={10} digits={1} suffix={t.animation.seconds} onCommit={setFadeIn} />
            <NumberField label={t.pro.fadeOut} value={loop ? 0 : fadeOut} min={0} max={10} digits={1} suffix={t.animation.seconds} disabled={loop} onCommit={setFadeOut} />
            <label className="col-span-2 flex items-center gap-2 text-xs" title={t.pro.duckHint}>
              <input type="checkbox" className="size-4 accent-accent" checked={duck} onChange={(event) => setDuck(event.target.checked)} data-musica-ducking="" />
              {t.pro.duckNew}
            </label>
            <button type="button" className="panel-action col-span-2" onClick={() => setVariant((value) => (value + 1) % 8)} data-otra-version="">
              <Shuffle size={15} aria-hidden />
              {t.pro.variant} · {t.pro.variantLabel(variant)}
            </button>
            <Button variant="primary" className="col-span-2" disabled={readOnly || working || !page} onClick={() => void insertMusic(false)} data-insertar-musica="">
              <Music size={15} aria-hidden />
              {t.pro.insert}
            </Button>
            <button type="button" className="panel-action col-span-2" disabled={readOnly || working || !page} onClick={() => void insertMusic(true)} data-insertar-musica-cabezal="">
              <Plus size={15} aria-hidden />
              {t.pro.insertAt}
            </button>
          </div>
          <ul className="grid gap-1" aria-label={t.pro.tabs.music}>
            {MUSIC_STYLES.map((id) => {
              const key = `m:${id}:${variant}`;
              const chosen = style === id;
              return (
                <li key={id} className={cn('flex items-start gap-2 border p-2', chosen ? 'border-highlight bg-tint' : 'border-line')} data-estilo-musica={id}>
                  <button
                    type="button"
                    className="panel-icon flex-none"
                    aria-label={playing === key ? t.pro.stop : t.pro.listen(t.pro.styles[id])}
                    title={playing === key ? t.pro.stop : t.pro.listen(t.pro.styles[id])}
                    disabled={working && busy?.key !== key}
                    onClick={() => {
                      setStyle(id);
                      void play(key, () => makeMusic({ style: id, seconds: Math.min(20, wanted), loop: true, variant }));
                    }}
                    data-escuchar-musica={id}
                  >
                    {playing === key ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
                  </button>
                  <button type="button" className="min-w-0 flex-1 text-left" aria-pressed={chosen} onClick={() => setStyle(id)}>
                    <span className="block text-sm font-semibold">{t.pro.styles[id]}</span>
                    <span className="block text-xs text-soft">{t.pro.styleHints[id]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <ul className="grid grid-cols-2 gap-1" aria-label={t.pro.tabs.sfx}>
          {SFX_IDS.map((id) => {
            const key = `s:${id}`;
            return (
              <li key={id} className="flex items-center gap-1 border border-line p-1" data-efecto-sonido={id}>
                <button type="button" className="panel-icon flex-none" aria-label={playing === key ? t.pro.stop : t.pro.listen(t.pro.sfx[id])} title={t.pro.listen(t.pro.sfx[id])} disabled={working && busy?.key !== key} onClick={() => void play(key, () => makeSfx(id))} data-escuchar-efecto={id}>
                  {playing === key ? <Pause size={14} aria-hidden /> : <Volume2 size={14} aria-hidden />}
                </button>
                <button
                  type="button"
                  className="min-w-0 flex-1 truncate text-left text-xs font-medium"
                  title={`${t.pro.insertAt}: ${t.pro.sfx[id]}`}
                  disabled={readOnly || working || !page}
                  onClick={() => {
                    useAnimation.setState({ open: true });
                    void insertSfx(id);
                  }}
                  data-insertar-efecto={id}
                >
                  {t.pro.sfx[id]}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
