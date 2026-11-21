// Panel «Animar» del inspector (Etapa 9): entrada, énfasis y salida de un objeto, su tramo en la
// página, sus fotogramas clave; y, sin selección, la duración de la página y el audio del diseño.
import { CopyCheck, Diamond, Music, Play, Plus, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { resolveAudioTracks } from '../../core/video/audio-tracks';
import { speedOf } from '../../core/video/clip-media';
import { previousClip, resolveTracks } from '../../core/video/tracks';
import { moveAudioTo, moveClipTo, patchAudio, setAudioClipKeepPitch, setAudioClipSpeed, setTransition } from '../../state/editor/video';
import { useRef, useState } from 'react';
import { isAudioMime } from '../../core/assets/types';
import { emphasisEffect, motionEffect } from '../../core/animation/edit';
import { formatTime } from '../../core/animation/timeline';
import {
  CLIP_TRANSITIONS,
  EASINGS,
  EMPHASIS_TYPES,
  MOTION_DIRECTIONS,
  MOTION_TYPES,
  SPEED_PRESETS,
  pageDuration,
  type AudioClip,
  type ClipTransitionType,
  type DocumentObject,
  type Easing,
  type EmphasisType,
  type MotionEffect,
  type MotionType,
  type ObjectAnimation,
} from '../../core/document/model';
import { parentOf } from '../../core/document/tree';
import { t } from '../../i18n/es-MX';
import { seekTo, useAnimation } from '../../state/animation';
import { useData } from '../../state/data';
import {
  addAudioClip,
  addKeyframeAtPlayhead,
  applyDurationToAllPages,
  changeAudioClip,
  changeKeyframe,
  clearAnimation,
  deleteAudioClip,
  deleteKeyframe,
  setPageDuration,
  updateAnimation,
} from '../../state/editor/animation';
import { currentPage, useEditor } from '../../state/editor/store';
import { prefersReducedMotion } from '../../state/present';
import { toastError } from '../../state/toasts';
import { importFiles } from '../library/actions';
import { NumberField, PanelSection, RangeField, SmallSelect } from '../editor/panels/fields';
import { playFromStart } from './controller';
import { AudioProFields, ClipEffectsSection, KeyPresetButtons } from './ProFields';

const seconds = (ms: number) => ms / 1000;

function easingOptions() {
  return EASINGS.map((value) => ({ value, label: t.animation.easings[value] ?? value }));
}

function MotionFields({ object, which, effect, disabled }: { object: DocumentObject; which: 'enter' | 'exit'; effect: MotionEffect | null; disabled: boolean }) {
  const names = which === 'enter' ? t.animation.motions : t.animation.exitMotions;
  const set = (next: MotionEffect | null, key?: string) =>
    updateAnimation(object.id, (animation) => ({ ...animation, [which]: next }), key ? { id: `${which}:${key}:${object.id}` } : undefined);
  return (
    <PanelSection title={which === 'enter' ? t.animation.enter : t.animation.exit}>
      <div className="grid grid-cols-2 gap-2" data-efecto={which}>
        <div className="col-span-2">
          <SmallSelect
            label={t.animation.effect}
            value={effect?.type ?? ''}
            disabled={disabled}
            options={[{ value: '', label: t.animation.noneFem }, ...MOTION_TYPES.map((value) => ({ value, label: names[value] ?? value }))]}
            onChange={(value) => set(value ? motionEffect(value as MotionType, effect) : null)}
          />
        </div>
        {effect && (effect.type === 'slide' || effect.type === 'spin') && (
          <div className="col-span-2">
            <SmallSelect
              label={effect.type === 'spin' ? t.animation.turn : which === 'enter' ? t.animation.direction : t.animation.directionExit}
              value={effect.direction}
              disabled={disabled}
              options={
                effect.type === 'spin'
                  ? (['left', 'right'] as const).map((value) => ({ value, label: t.animation.spins[value] ?? value }))
                  : MOTION_DIRECTIONS.map((value) => ({ value, label: t.animation.directions[value] ?? value }))
              }
              onChange={(value) => set({ ...effect, direction: value as MotionEffect['direction'] })}
            />
          </div>
        )}
        {effect && effect.type !== 'appear' && (
          <>
            <NumberField
              label={t.animation.duration}
              value={seconds(effect.duration)}
              min={0.1}
              max={20}
              digits={2}
              suffix={t.animation.seconds}
              disabled={disabled}
              onCommit={(value) => set({ ...effect, duration: Math.round(value * 1000) }, 'duracion')}
            />
            <SmallSelect
              label={t.animation.speed}
              value={effect.easing}
              disabled={disabled}
              options={easingOptions()}
              onChange={(value) => set({ ...effect, easing: value as Easing })}
            />
          </>
        )}
      </div>
    </PanelSection>
  );
}

function EmphasisFields({ object, animation, disabled }: { object: DocumentObject; animation: ObjectAnimation; disabled: boolean }) {
  const effect = animation.emphasis;
  return (
    <PanelSection title={t.animation.emphasis}>
      <div className="grid grid-cols-2 gap-2" data-efecto="emphasis">
        <div className={effect ? '' : 'col-span-2'}>
          <SmallSelect
            label={t.animation.effect}
            value={effect?.type ?? ''}
            disabled={disabled}
            options={[{ value: '', label: t.animation.none }, ...EMPHASIS_TYPES.map((value) => ({ value, label: t.animation.emphases[value] ?? value }))]}
            onChange={(value) => updateAnimation(object.id, (current) => ({ ...current, emphasis: value ? emphasisEffect(value as EmphasisType, current.emphasis) : null }))}
          />
        </div>
        {effect && (
          <NumberField
            label={t.animation.repeatEvery}
            value={seconds(effect.duration)}
            min={0.1}
            max={20}
            digits={2}
            suffix={t.animation.seconds}
            disabled={disabled}
            onCommit={(value) => updateAnimation(object.id, (current) => ({ ...current, emphasis: current.emphasis ? { ...current.emphasis, duration: Math.round(value * 1000) } : null }))}
          />
        )}
      </div>
    </PanelSection>
  );
}

function SpanFields({ object, animation, duration, disabled }: { object: DocumentObject; animation: ObjectAnimation; duration: number; disabled: boolean }) {
  const untilEnd = animation.end === null;
  return (
    <PanelSection title={t.animation.span}>
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label={t.animation.start}
          value={seconds(animation.start)}
          min={0}
          max={seconds(duration)}
          digits={2}
          suffix={t.animation.seconds}
          disabled={disabled}
          onCommit={(value) => updateAnimation(object.id, (current, total) => ({ ...current, ...clampTo(value * 1000, current.end, total) }))}
        />
        <NumberField
          label={t.animation.end}
          value={seconds(animation.end ?? duration)}
          min={0}
          max={seconds(duration)}
          digits={2}
          suffix={t.animation.seconds}
          disabled={disabled || untilEnd}
          onCommit={(value) => updateAnimation(object.id, (current, total) => ({ ...current, ...clampTo(current.start, value * 1000, total) }))}
        />
      </div>
      <label className="mt-2 flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          className="size-4 accent-accent"
          checked={untilEnd}
          disabled={disabled}
          onChange={(event) => updateAnimation(object.id, (current, total) => ({ ...current, end: event.target.checked ? null : Math.min(total, Math.max(current.start + 100, total - 1000)) }))}
        />
        {t.animation.untilEnd}
      </label>
    </PanelSection>
  );
}

function clampTo(start: number, end: number | null, total: number) {
  const safeStart = Math.round(Math.min(Math.max(0, start), total - 100));
  if (end === null) return { start: safeStart, end: null };
  const safeEnd = Math.round(Math.min(total, Math.max(safeStart + 100, end)));
  return { start: safeStart, end: safeEnd >= total ? null : safeEnd };
}

function KeyframeFields({ object, animation, disabled }: { object: DocumentObject; animation: ObjectAnimation; disabled: boolean }) {
  const time = useAnimation((state) => state.time);
  const selected = useAnimation((state) => state.keyframe);
  const frame = animation.keyframes.find((item) => item.id === selected?.id && selected.objectId === object.id) ?? null;
  const change = (patch: Parameters<typeof changeKeyframe>[2], key: string) => frame && changeKeyframe(object.id, frame.id, patch, { id: `fotograma:${key}:${frame.id}` });
  return (
    <PanelSection title={t.animation.keyframes}>
      <p className="mb-2 text-xs text-soft">{t.animation.keyframesHint}</p>
      <KeyPresetButtons object={object} disabled={disabled} />
      <button type="button" className="panel-action w-full" disabled={disabled} onClick={() => addKeyframeAtPlayhead(object.id)} data-anadir-fotograma="">
        <Plus size={15} aria-hidden />
        {t.animation.addKeyframe(formatTime(time))}
      </button>
      {animation.keyframes.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1" aria-label={t.animation.keyframes}>
          {animation.keyframes.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="chip inline-flex items-center gap-1"
                aria-pressed={frame?.id === item.id}
                aria-label={t.animation.goToKeyframe(formatTime(item.time))}
                onClick={() => {
                  useAnimation.setState({ keyframe: { objectId: object.id, id: item.id } });
                  seekTo(item.time);
                }}
              >
                <Diamond size={11} aria-hidden />
                {formatTime(item.time)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {frame && (
        <div className="mt-3 grid grid-cols-2 gap-2" data-fotograma-campos={frame.id}>
          <p className="col-span-2 text-xs font-semibold text-soft">{t.animation.keyframeAt(formatTime(frame.time))}</p>
          <NumberField label={t.animation.keyTime} value={seconds(frame.time)} min={0} max={600} digits={2} suffix={t.animation.seconds} disabled={disabled} onCommit={(value) => change({ time: value * 1000 }, 't')} />
          <NumberField label={t.animation.keyScale} value={frame.scale * 100} min={1} max={2000} digits={0} suffix="%" disabled={disabled} onCommit={(value) => change({ scale: value / 100 }, 's')} />
          <NumberField label={t.animation.keyX} value={frame.dx} digits={0} suffix="px" disabled={disabled} onCommit={(value) => change({ dx: value }, 'x')} />
          <NumberField label={t.animation.keyY} value={frame.dy} digits={0} suffix="px" disabled={disabled} onCommit={(value) => change({ dy: value }, 'y')} />
          <NumberField label={t.animation.keyRotation} value={frame.rotation} digits={0} suffix="°" disabled={disabled} onCommit={(value) => change({ rotation: value }, 'r')} />
          <NumberField label={t.animation.keyOpacity} value={frame.opacity * 100} min={0} max={100} digits={0} suffix="%" disabled={disabled} onCommit={(value) => change({ opacity: value / 100 }, 'o')} />
          <div className="col-span-2">
            <SmallSelect label={t.animation.keyEasing} value={frame.easing} disabled={disabled} options={easingOptions()} onChange={(value) => change({ easing: value as Easing }, 'e')} />
          </div>
          <button type="button" className="panel-action col-span-2" disabled={disabled} onClick={() => deleteKeyframe(object.id, frame.id)}>
            <Trash2 size={15} aria-hidden />
            {t.animation.deleteKeyframe}
          </button>
        </div>
      )}
    </PanelSection>
  );
}

/** El clip en la línea de tiempo (mejora, bloque 2): su pista y la transición desde el anterior. */
function ClipSection({ object, disabled }: { object: DocumentObject; disabled: boolean }) {
  const page = useEditor((state) => currentPage(state));
  if (!page) return null;
  const tracks = resolveTracks(page);
  const current = tracks.find((entry) => entry.clips.some((clip) => clip.id === object.id));
  const counts = new Map<string, number>();
  const options = [...tracks].reverse().map((entry) => ({ entry }));
  const numbered = [...tracks].map((entry) => {
    const kind = entry.track.subtitles ? 'subtitles' : entry.track.kind;
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    return [entry.track.id, entry.track.name || t.video.trackName(kind, n)] as const;
  });
  const names = new Map(numbered);
  const previous = previousClip(page, object.id);
  const transition = object.transition ?? null;
  const start = object.animation?.start ?? 0;
  return (
    <PanelSection title={t.video.clipSection}>
      <div className="grid grid-cols-2 gap-2" data-clip-campos={object.id}>
        <div className="col-span-2">
          <SmallSelect
            label={t.video.trackField}
            value={current?.track.id ?? ''}
            disabled={disabled}
            options={options.map(({ entry }) => ({ value: entry.track.id, label: names.get(entry.track.id) ?? entry.track.id }))}
            onChange={(trackId) => moveClipTo(object.id, start, trackId)}
          />
        </div>
        <SmallSelect
          label={t.video.transition}
          value={transition?.type ?? ''}
          disabled={disabled || !previous}
          options={[{ value: '', label: t.animation.noneFem }, ...CLIP_TRANSITIONS.map((type) => ({ value: type, label: t.video.transitions[type] ?? type }))]}
          onChange={(type) => setTransition(object.id, type ? { type: type as ClipTransitionType, duration: transition?.duration ?? 500 } : null)}
        />
        <NumberField
          label={t.video.transitionDuration}
          value={(transition?.duration ?? 500) / 1000}
          min={0.1}
          max={5}
          digits={2}
          suffix={t.animation.seconds}
          disabled={disabled || !transition}
          onCommit={(value) => transition && setTransition(object.id, { ...transition, duration: Math.round(value * 1000) })}
        />
      </div>
      <p className="mt-2 text-xs text-soft">{previous ? t.video.transitionHint(previous.name) : t.video.needAdjacent}</p>
      {(object.type === 'video' || object.type === 'image') && (
        <button type="button" className="panel-action mt-2 w-full" onClick={() => useEditor.setState({ panelTab: 'design' })}>
          <SlidersHorizontal size={15} aria-hidden />
          {object.type === 'video' ? t.video.moreVideo : t.video.moreImage}
        </button>
      )}
    </PanelSection>
  );
}

function ObjectAnimationFields({ object, disabled }: { object: DocumentObject; disabled: boolean }) {
  const page = useEditor((state) => currentPage(state));
  const duration = page ? pageDuration(page) : 5000;
  const animation: ObjectAnimation = object.animation ?? { start: 0, end: null, enter: null, exit: null, emphasis: null, keyframes: [] };
  return (
    <>
      <p className="truncate px-3 pt-3 text-sm font-semibold" title={object.name}>
        {object.name}
      </p>
      <div className="grid grid-cols-2 gap-1 border-b border-tint-strong px-3 py-2">
        <button type="button" className="panel-action" onClick={playFromStart} data-ver-animacion="">
          <Play size={15} aria-hidden />
          {t.animation.preview}
        </button>
        <button type="button" className="panel-action" disabled={disabled || !object.animation} onClick={() => clearAnimation(object.id)}>
          <Trash2 size={15} aria-hidden />
          {t.animation.remove}
        </button>
      </div>
      <ClipSection object={object} disabled={disabled} />
      <ClipEffectsSection object={object} disabled={disabled} />
      <MotionFields object={object} which="enter" effect={animation.enter} disabled={disabled} />
      <EmphasisFields object={object} animation={animation} disabled={disabled} />
      <MotionFields object={object} which="exit" effect={animation.exit} disabled={disabled} />
      <SpanFields object={object} animation={animation} duration={duration} disabled={disabled} />
      <KeyframeFields object={object} animation={animation} disabled={disabled} />
      {prefersReducedMotion() && <p className="px-3 py-3 text-xs text-soft">{t.animation.reducedMotionNote}</p>}
    </>
  );
}

function ClipFields({ clip, disabled }: { clip: AudioClip; disabled: boolean }) {
  const key = (name: string) => ({ id: `audio:${name}:${clip.id}` });
  const doc = useEditor((state) => state.doc);
  const tracks = doc ? resolveAudioTracks(doc) : [];
  return (
    <PanelSection title={t.animation.clip}>
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Music size={15} aria-hidden />
        <span className="truncate">{clip.name}</span>
      </p>
      <p className="mb-2 text-xs text-soft">{t.animation.clipSource(formatTime(clip.sourceDuration))}</p>
      <div className="grid grid-cols-2 gap-2" data-pista-campos={clip.id}>
        <NumberField label={t.animation.clipStart} value={seconds(clip.start)} min={0} digits={2} suffix={t.animation.seconds} disabled={disabled} onCommit={(value) => changeAudioClip(clip.id, { start: value * 1000 }, key('inicio'))} />
        <NumberField label={t.animation.trimStart} value={seconds(clip.trimStart)} min={0} digits={2} suffix={t.animation.seconds} disabled={disabled} onCommit={(value) => changeAudioClip(clip.id, { trimStart: value * 1000 }, key('recorte'))} />
        <NumberField label={t.animation.clipLength} value={seconds(clip.length)} min={0.1} digits={2} suffix={t.animation.seconds} disabled={disabled} onCommit={(value) => changeAudioClip(clip.id, { length: value * 1000 }, key('largo'))} />
        <NumberField label={t.animation.fadeIn} value={seconds(clip.fadeIn)} min={0} digits={2} suffix={t.animation.seconds} disabled={disabled} onCommit={(value) => changeAudioClip(clip.id, { fadeIn: value * 1000 }, key('entrada'))} />
        <NumberField label={t.animation.fadeOut} value={seconds(clip.fadeOut)} min={0} digits={2} suffix={t.animation.seconds} disabled={disabled} onCommit={(value) => changeAudioClip(clip.id, { fadeOut: value * 1000 }, key('salida'))} />
        <div className="col-span-2">
          <RangeField label={t.animation.volume} value={clip.volume * 100} min={0} max={100} suffix=" %" disabled={disabled} onChange={(value) => changeAudioClip(clip.id, { volume: value / 100 }, key('volumen'))} />
        </div>
        <SmallSelect
          label={t.video.speed}
          value={String(speedOf(clip))}
          disabled={disabled}
          options={[...new Set([speedOf(clip), ...SPEED_PRESETS])].map((value) => ({ value: String(value), label: t.video.speedValue(value) }))}
          onChange={(value) => setAudioClipSpeed(clip.id, Number(value))}
        />
        <SmallSelect
          label={t.video.trackField}
          value={tracks.find((entry) => entry.clips.some((item) => item.id === clip.id))?.track.id ?? ''}
          disabled={disabled}
          options={tracks.map((entry, index) => ({ value: entry.track.id, label: entry.track.name || t.video.trackName('audio', index + 1) }))}
          onChange={(trackId) => moveAudioTo(clip.id, clip.start, trackId)}
        />
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" className="size-4 accent-accent" checked={Boolean(clip.muted)} disabled={disabled} onChange={(event) => patchAudio(clip.id, { muted: event.target.checked })} data-silenciar-audio="" />
          {t.video.mute}
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" className="size-4 accent-accent" checked={Boolean(clip.reverse)} disabled={disabled} onChange={(event) => patchAudio(clip.id, { reverse: event.target.checked })} />
          {t.video.reverse}
        </label>
        <label className="col-span-2 flex items-center gap-2 text-xs" title={t.video.keepPitchNote}>
          <input type="checkbox" className="size-4 accent-accent" checked={clip.keepPitch !== false} disabled={disabled} onChange={(event) => setAudioClipKeepPitch(clip.id, event.target.checked)} data-conservar-tono-audio="" />
          {t.video.keepPitch}
        </label>
        {speedOf(clip) !== 1 && <p className="col-span-2 text-xs text-soft">{clip.keepPitch === false ? t.video.speedNote : t.video.keepPitchNote}</p>}
        <AudioProFields clip={clip} disabled={disabled} />
        <button type="button" className="panel-action col-span-2" disabled={disabled} onClick={() => deleteAudioClip(clip.id)}>
          <Trash2 size={15} aria-hidden />
          {t.animation.removeClip}
        </button>
      </div>
    </PanelSection>
  );
}

function PageAnimationFields({ disabled }: { disabled: boolean }) {
  const doc = useEditor((state) => state.doc);
  const page = useEditor((state) => currentPage(state));
  const assets = useData((state) => state.assets);
  const selectedClip = useAnimation((state) => state.audioClip);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pick, setPick] = useState('');
  if (!doc || !page) return null;
  const audios = assets.filter((asset) => isAudioMime(asset.type));
  const clip = (doc.audio ?? []).find((item) => item.id === selectedClip) ?? null;
  return (
    <>
      <p className="px-3 pt-3 text-xs text-soft">{t.animation.pickSomething}</p>
      <PanelSection title={t.animation.page}>
        <NumberField
          label={t.animation.pageDuration}
          value={seconds(pageDuration(page))}
          min={0.5}
          max={600}
          digits={1}
          suffix={t.animation.seconds}
          disabled={disabled}
          onCommit={(value) => setPageDuration(page.id, value * 1000)}
        />
        {doc.pages.length > 1 && (
          <button type="button" className="panel-action mt-2 w-full" disabled={disabled} onClick={applyDurationToAllPages}>
            <CopyCheck size={15} aria-hidden />
            {t.animation.durationAll}
          </button>
        )}
      </PanelSection>
      {clip && <ClipFields clip={clip} disabled={disabled} />}
      <PanelSection title={t.animation.designAudio}>
        <p className="mb-2 text-xs text-soft">{t.animation.designAudioHint}</p>
        {(doc.audio ?? []).length === 0 ? (
          <p className="mb-2 text-xs text-soft">{t.animation.noAudio}</p>
        ) : (
          <ul className="mb-2 grid gap-1">
            {(doc.audio ?? []).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="chip flex w-full items-center gap-1"
                  aria-pressed={item.id === selectedClip}
                  onClick={() => useAnimation.setState({ audioClip: item.id, open: true })}
                >
                  <Music size={12} aria-hidden />
                  <span className="truncate">{item.name}</span>
                  <span className="ml-auto text-xs tabular-nums">{formatTime(item.start)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {audios.length > 0 && (
          <div className="mb-2 grid grid-cols-[1fr_auto] items-end gap-1">
            <SmallSelect
              label={t.animation.pickAudio}
              value={pick}
              disabled={disabled}
              options={[{ value: '', label: '—' }, ...audios.map((asset) => ({ value: asset.id, label: asset.name }))]}
              onChange={setPick}
            />
            <button
              type="button"
              className="panel-action"
              disabled={disabled || !pick}
              onClick={() => {
                const asset = audios.find((item) => item.id === pick);
                if (asset) addAudioClip(asset);
                setPick('');
              }}
            >
              <Plus size={15} aria-hidden />
              {t.animation.addFromLibrary}
            </button>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          data-importar-audio=""
          onChange={async (event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = '';
            try {
              const imported = await importFiles(files);
              for (const asset of imported) if (isAudioMime(asset.type)) addAudioClip(asset);
            } catch (error) {
              toastError(error);
            }
          }}
        />
        <button type="button" className="panel-action w-full" disabled={disabled} onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden />
          {t.animation.importAudio}
        </button>
      </PanelSection>
    </>
  );
}

export function AnimatePanel() {
  const selection = useEditor((state) => state.selection);
  const page = useEditor((state) => currentPage(state));
  const readOnly = useEditor((state) => state.readOnly);
  const [first] = selection;
  if (!page) return null;
  const top = first ? page.objects.find((object) => object.id === first) : undefined;
  if (first && !top) {
    const parent = parentOf(page.objects, first);
    return (
      <div className="px-3 py-3 text-sm">
        <p className="mb-2 text-soft">{t.animation.groupChild}</p>
        {parent && (
          <button type="button" className="panel-action" onClick={() => useEditor.setState({ selection: [parent.id] })}>
            {t.animation.selectGroup}
          </button>
        )}
      </div>
    );
  }
  if (top && selection.length === 1) return <ObjectAnimationFields object={top} disabled={readOnly || top.locked} />;
  return <PageAnimationFields disabled={readOnly} />;
}
