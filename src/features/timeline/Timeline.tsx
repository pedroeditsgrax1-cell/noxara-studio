// Línea de tiempo por pistas (Etapa 9, ampliada en la mejora, bloque 2): reproducir y pausar,
// cabezal con ratón, dedo o teclado, pistas de video, imagen, texto, elementos y audio con varios
// clips cada una; mover clips (también entre pistas), recortar sus bordes, imán, acercar y alejar,
// fotogramas clave, transiciones y menú del clic derecho. Lo que se ve es lo que se exporta.
import {
  Activity,
  ArrowLeftToLine,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  Eye,
  EyeOff,
  Gauge,
  Lock,
  LockOpen,
  Magnet,
  Maximize2,
  Pause,
  Play,
  Plus,
  Scissors,
  SkipBack,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Split,
  Subtitles,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { REST_POSE, pagePoses } from '../../core/animation/evaluate';
import { formatTime, pageOffsets } from '../../core/animation/timeline';
import { SPEED_PRESETS, pageDuration, type AudioClip, type DocumentObject, type Keyframe, type NoxaraDocument, type Page } from '../../core/document/model';
import { resolveAudioTracks, type ResolvedAudioTrack } from '../../core/video/audio-tracks';
import { isFrozen, speedOf } from '../../core/video/clip-media';
import { VIDEO_FORMATS, matchFormat, type VideoFormatId } from '../../core/video/format';
import { snapMove, snapPoints, snapTime } from '../../core/video/snap';
import { pageBeatTimes } from '../../core/audio/beats';
import { clipEnd, clipStart, isOpenEnded, previousClip, resolveTracks, type ResolvedTrack } from '../../core/video/tracks';
import { t } from '../../i18n/es-MX';
import { MIN_TIMELINE_HEIGHT, maxTimelineHeight, seekTo, setTimelineHeight, setTimelineZoom, useAnimation } from '../../state/animation';
import { changeKeyframe, deleteKeyframe, setPageDuration } from '../../state/editor/animation';
import { openContextMenu } from '../../state/editor/context-menu';
import { currentPage, useEditor } from '../../state/editor/store';
import {
  currentOffset,
  deleteAudioById,
  deleteClipById,
  duplicateAudioById,
  duplicateClipById,
  freezeAtPlayhead,
  moveAudioTo,
  moveClipTo,
  removeVisualTrack,
  renameVisualTrack,
  separateAudioOf,
  setAudioClipSpeed,
  setMusicTrack,
  setSpeed,
  setVideoFormat,
  setVisualTrackHidden,
  setVisualTrackLocked,
  splitAudioAt,
  splitClipAt,
  trimAudioTo,
  trimClipTo,
} from '../../state/editor/video';
import { cn } from '../../ui/cn';
import { NumberField } from '../editor/panels/fields';
import { TIMELINE_SHORTCUTS, TRACK_ICONS } from './clipMenu';
import { exitPreview, pause, togglePlay } from './controller';
import { MAGNET_PX, rulerStep, snapStep, tickLabel, useDragger, type Dragger } from './drag';
import { MediaPickerDialog } from './MediaPickerDialog';
import { SubtitlesDialog } from './SubtitlesDialog';

// Mejora, bloque 7: los momentos recomendados se descargan al abrirlos.
const MomentsDialog = lazy(() => import('./MomentsDialog'));

function MomentsHost() {
  const open = useAnimation((state) => state.moments);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <MomentsDialog />
    </Suspense>
  );
}
import { AudioWave, VideoFrames } from './MediaStrips';
import { useData } from '../../state/data';

const KEY_STEP = 100;
const KEY_STEP_BIG = 1000;

type Drag =
  | { kind: 'move' | 'start' | 'end'; id: string; audio: boolean; delta: number; lane: string | null; guide: number | null }
  | { kind: 'key'; id: string; objectId: string; delta: number };

function arrowDelta(event: KeyboardEvent): number | null {
  const step = event.shiftKey ? KEY_STEP_BIG : KEY_STEP;
  if (event.key === 'ArrowRight' || event.key === 'ArrowUp') return step;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') return -step;
  return null;
}

const pct = (ms: number, duration: number) => `${(Math.min(Math.max(ms, 0), duration) / duration) * 100}%`;
const isMenuKey = (event: KeyboardEvent) => event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);

function menuAt(element: Element): { x: number; y: number } {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + Math.min(rect.width / 2, 24), y: rect.bottom };
}

/** Nombre visible de una pista: el suyo, o «Video 2», «Texto 1», «Subtítulos»… */
function trackLabels(tracks: readonly ResolvedTrack[]): Map<string, string> {
  const counts = new Map<string, number>();
  const names = new Map<string, string>();
  for (const entry of tracks) {
    const kind = entry.track.subtitles ? 'subtitles' : entry.track.kind;
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    names.set(entry.track.id, entry.track.name || t.video.trackName(kind, n));
  }
  return names;
}

function Playhead({ duration }: { duration: number }) {
  const time = useAnimation((state) => state.time);
  return <div className="timeline-playhead" style={{ left: pct(time, duration) }} aria-hidden data-cabezal-linea="" />;
}

function Ruler({ duration, trackRef, width, beats }: { duration: number; trackRef: RefObject<HTMLDivElement | null>; width: number; beats: readonly number[] }) {
  const time = useAnimation((state) => state.time);
  const beatSnap = useAnimation((state) => state.beatSnap && state.magnet);
  const seconds = duration / 1000;
  const step = rulerStep(width / Math.max(0.001, seconds));
  const ticks = Array.from({ length: Math.floor(seconds / step + 1e-9) + 1 }, (_, index) => index * step);
  const seekFromPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    pause();
    const at = Math.min(duration, Math.max(0, ((clientX - rect.left) / rect.width) * duration));
    // Mejora, bloque 7: con el imán a los golpes, el cabezal se pega al golpe cercano (para cortar ahí).
    const snapped = beatSnap && beats.length > 0 ? snapTime(at, beats, (MAGNET_PX / Math.max(1, rect.width)) * duration) : at;
    seekTo(snapped === at ? snapStep(at) : snapped);
  };
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button > 0) return;
    event.preventDefault();
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    element.focus();
    seekFromPointer(event.clientX);
    const move = (next: PointerEvent) => seekFromPointer(next.clientX);
    const up = () => {
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const delta = arrowDelta(event);
    let next: number | null = null;
    if (delta !== null) next = time + delta;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = duration;
    else if (event.key === 'PageUp') next = time + KEY_STEP_BIG;
    else if (event.key === 'PageDown') next = time - KEY_STEP_BIG;
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    pause();
    seekTo(Math.min(duration, Math.max(0, next)));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t.animation.playhead}
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={Math.round(time)}
      aria-valuetext={t.animation.playheadValue(formatTime(time), formatTime(duration))}
      className="timeline-ruler"
      data-cabezal=""
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    >
      {ticks.map((tick) => (
        <span key={tick} className="timeline-tick" style={{ left: pct(tick * 1000, duration) }}>
          {tickLabel(tick)}
        </span>
      ))}
      {beats.map((beat) => (
        <span key={beat} className="timeline-beat" style={{ left: pct(beat, duration) }} aria-hidden data-golpe={beat} />
      ))}
      <span className="timeline-knob" style={{ left: pct(time, duration) }} aria-hidden />
    </div>
  );
}

/** Pose del objeto en el cabezal (con transiciones), para lectores de pantalla y pruebas. */
function PoseProbe({ page, objectId, doc }: { page: Page; objectId: string; doc: NoxaraDocument }) {
  const time = useAnimation((state) => state.time);
  const pose = pagePoses(page, time, { pageWidth: doc.width, pageHeight: doc.height }).get(objectId) ?? REST_POSE;
  return <span hidden data-pose={JSON.stringify(pose)} />;
}

interface Shared {
  doc: NoxaraDocument;
  page: Page;
  duration: number;
  offset: number;
  drag: Drag | null;
  setDrag: (drag: Drag | null) => void;
  dragger: Dragger;
  readOnly: boolean;
  /** Puntos donde se pega el imán (ms de la página) para un clip. */
  points: (except: string) => number[];
  /** Milisegundos que equivalen al umbral del imán. */
  threshold: number;
}

/** Inicio, final y guía del imán mientras se arrastra un clip. */
function dragged(drag: Drag | null, id: string, start: number, end: number): { start: number; end: number } {
  if (!drag || drag.kind === 'key' || drag.id !== id) return { start, end };
  if (drag.kind === 'move') return { start: start + drag.delta, end: end + drag.delta };
  if (drag.kind === 'start') return { start: Math.min(end - 100, start + drag.delta), end };
  return { start, end: Math.max(start + 100, end + drag.delta) };
}

/** Desplazamiento con imán para un arrastre de `kind`. */
function magnetDelta(kind: 'move' | 'start' | 'end', start: number, end: number, delta: number, shared: Shared, id: string): { delta: number; guide: number | null } {
  if (!useAnimation.getState().magnet) return { delta, guide: null };
  const points = shared.points(id);
  if (kind === 'move') {
    const result = snapMove(start + delta, end - start, points, shared.threshold);
    return { delta: result.start - start, guide: result.point };
  }
  const edge = kind === 'start' ? start + delta : end + delta;
  const snapped = snapTime(edge, points, shared.threshold);
  return { delta: snapped - (kind === 'start' ? start : end), guide: snapped === edge ? null : snapped };
}

function ClipBar({ object, track, shared, selected }: { object: DocumentObject; track: ResolvedTrack; shared: Shared; selected: boolean }) {
  const { duration, page, dragger, setDrag, drag, readOnly } = shared;
  const selectedKey = useAnimation((state) => state.keyframe);
  const locked = readOnly || object.locked;
  const animation = object.animation ?? null;
  const baseStart = clipStart(object);
  const baseEnd = clipEnd(object, duration);
  const { start, end } = dragged(drag, object.id, baseStart, baseEnd);
  const width = Math.max(0, end - start);
  const previous = previousClip(page, object.id);
  const transition = previous && object.transition ? object.transition : null;
  const video = object.type === 'video' ? object : null;
  const videoAsset = useData((state) => (video ? state.assets.find((asset) => `asset:${asset.id}` === video.src) : undefined));
  const videoAspect = videoAsset?.width && videoAsset.height ? videoAsset.width / videoAsset.height : object.width / Math.max(1, object.height);
  const select = () => {
    useEditor.setState({ selection: [object.id], panelTab: 'animate' });
    useAnimation.setState({ audioClip: null });
  };
  const menu = (x: number, y: number, keyboard: boolean) => {
    select();
    openContextMenu(x, y, keyboard, { kind: 'clip', id: object.id });
  };
  const enterMs = animation?.enter && animation.enter.type !== 'appear' ? Math.min(animation.enter.duration, width) : 0;
  const exitMs = animation?.exit && animation.exit.type !== 'appear' ? Math.min(animation.exit.duration, width) : 0;
  const startDrag = (kind: 'move' | 'start' | 'end') => (event: React.PointerEvent) => {
    if (locked && kind !== 'move') return;
    dragger(event, {
      laneGroup: kind === 'move' ? 'visual' : undefined,
      onMove: ({ delta, lane }) => {
        if (locked) return;
        const snapped = magnetDelta(kind, baseStart, baseEnd, delta, shared, object.id);
        setDrag({ kind, id: object.id, audio: false, delta: snapped.delta, lane: kind === 'move' ? lane : null, guide: snapped.guide });
      },
      onEnd: ({ delta, lane }, moved) => {
        setDrag(null);
        if (!moved || locked) {
          if (kind === 'move') select();
          return;
        }
        const snapped = magnetDelta(kind, baseStart, baseEnd, delta, shared, object.id).delta;
        const targetLane = kind === 'move' && lane && lane !== track.track.id ? lane : undefined;
        if (snapped === 0 && !targetLane) return;
        if (kind === 'move') moveClipTo(object.id, baseStart + snapped, targetLane);
        else trimClipTo(object.id, kind, (kind === 'start' ? baseStart : baseEnd) + snapped);
        if (kind === 'move') select();
      },
      onLongPress: (x, y) => {
        setDrag(null);
        menu(x, y, false);
      },
    });
  };
  const onBodyKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (isMenuKey(event)) {
      event.preventDefault();
      event.stopPropagation();
      const at = menuAt(event.currentTarget);
      menu(at.x, at.y, true);
      return;
    }
    if (event.key === 'Enter') {
      select();
      return;
    }
    if (locked) return;
    const handled = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === 'Delete' || event.key === 'Backspace') {
      handled();
      deleteClipById(object.id, event.shiftKey);
      return;
    }
    if (event.key.toLowerCase() === 's' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      handled();
      splitClipAt(object.id);
      return;
    }
    if (event.key.toLowerCase() === 'd' && (event.ctrlKey || event.metaKey)) {
      handled();
      duplicateClipById(object.id);
      return;
    }
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      handled();
      const tracks = resolveTracks(page);
      const index = tracks.findIndex((entry) => entry.track.id === track.track.id);
      const target = tracks[index + (event.key === 'ArrowUp' ? 1 : -1)];
      if (target) moveClipTo(object.id, baseStart, target.track.id);
      return;
    }
    const delta = arrowDelta(event);
    if (delta === null) return;
    handled();
    moveClipTo(object.id, baseStart + delta, undefined, { id: `tramo:${object.id}` });
  };
  const onHandleKey = (edge: 'start' | 'end') => (event: KeyboardEvent) => {
    const delta = arrowDelta(event);
    if (delta === null || locked) return;
    event.preventDefault();
    event.stopPropagation();
    trimClipTo(object.id, edge, (edge === 'start' ? baseStart : baseEnd) + delta, { id: `borde:${edge}:${object.id}` });
  };
  const badges: string[] = [];
  if (video && speedOf(video) !== 1) badges.push(t.video.speedValue(speedOf(video)));
  if (video?.reverse) badges.push(t.video.reverseBadge);
  if (video && isFrozen(video)) badges.push(t.video.frozenBadge);

  return (
    <div className="contents" data-fila={object.id}>
      <div
        className={cn(
          'timeline-bar',
          animation ? 'timeline-bar-animated' : 'timeline-bar-still',
          selected && 'timeline-bar-selected',
          !object.visible && 'timeline-bar-hidden',
          object.locked && 'timeline-bar-locked',
        )}
        style={{ left: pct(start, duration), width: pct(width, duration) }}
        data-barra={object.id}
      >
        {/* Mejora, bloque 5: fotogramas reales del video a lo largo del clip. */}
        {video && <VideoFrames video={video} length={Math.max(1, width)} aspect={videoAspect} />}
        {enterMs > 0 && <span className="timeline-bar-enter" style={{ width: `${(enterMs / Math.max(1, width)) * 100}%` }} aria-hidden />}
        {exitMs > 0 && <span className="timeline-bar-exit" style={{ width: `${(exitMs / Math.max(1, width)) * 100}%` }} aria-hidden />}
        {transition && <span className="timeline-bar-transition" style={{ width: `${Math.min(100, (transition.duration / Math.max(1, width)) * 100)}%` }} aria-hidden />}
        <button
          type="button"
          className="timeline-bar-body"
          aria-label={t.video.clipLabel(object.name, formatTime(start), formatTime(end), badges.join(', '))}
          aria-pressed={selected}
          aria-keyshortcuts="Delete Shift+Delete S Control+D Alt+ArrowUp Alt+ArrowDown Shift+F10"
          disabled={readOnly}
          onKeyDown={onBodyKey}
          onPointerDown={startDrag('move')}
          onContextMenu={(event) => {
            event.preventDefault();
            menu(event.clientX, event.clientY, false);
          }}
        >
          <span className="timeline-bar-name">
            {object.name}
            {badges.length > 0 && <span className="timeline-bar-badge"> · {badges.join(' · ')}</span>}
          </span>
        </button>
        {previous && (
          <button
            type="button"
            className={cn('timeline-transition', transition && 'timeline-transition-on')}
            aria-label={transition ? t.video.transitionMarker(t.video.transitions[transition.type] ?? '', formatTime(transition.duration)) : t.video.transitionAdd}
            data-transicion={object.id}
            disabled={locked}
            onClick={(event) => {
              select();
              const at = menuAt(event.currentTarget);
              openContextMenu(at.x, at.y, event.detail === 0, { kind: 'transition', id: object.id });
            }}
          />
        )}
        <span
          role="slider"
          tabIndex={locked ? -1 : 0}
          aria-label={t.animation.startHandle(object.name)}
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Math.round(start)}
          aria-valuetext={formatTime(start)}
          aria-disabled={locked || undefined}
          className="timeline-handle timeline-handle-start"
          data-asa-inicio={object.id}
          onKeyDown={onHandleKey('start')}
          onPointerDown={startDrag('start')}
        />
        <span
          role="slider"
          tabIndex={locked ? -1 : 0}
          aria-label={t.animation.endHandle(object.name)}
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={Math.round(end)}
          aria-valuetext={formatTime(end)}
          aria-disabled={locked || undefined}
          className="timeline-handle timeline-handle-end"
          data-asa-final={object.id}
          onKeyDown={onHandleKey('end')}
          onPointerDown={startDrag('end')}
        />
      </div>
      {(animation?.keyframes ?? []).map((frame: Keyframe) => {
        const moving = drag?.kind === 'key' && drag.id === frame.id;
        const at = Math.min(duration, Math.max(0, frame.time + (moving ? drag.delta : 0)));
        const active = selectedKey?.id === frame.id;
        return (
          <button
            key={frame.id}
            type="button"
            className={cn('timeline-key', active && 'timeline-key-active')}
            style={{ left: pct(at, duration) }}
            aria-label={t.animation.keyframeLabel(object.name, formatTime(at))}
            aria-pressed={active}
            data-fotograma={frame.id}
            disabled={locked}
            onKeyDown={(event) => {
              const delta = arrowDelta(event);
              if (event.key === 'Delete' || event.key === 'Backspace') {
                event.preventDefault();
                event.stopPropagation();
                deleteKeyframe(object.id, frame.id);
                return;
              }
              if (delta === null) return;
              event.preventDefault();
              event.stopPropagation();
              changeKeyframe(object.id, frame.id, { time: frame.time + delta }, { id: `fotograma:${frame.id}` });
              seekTo(Math.min(duration, Math.max(0, frame.time + delta)));
            }}
            onPointerDown={(event) =>
              dragger(event, {
                onMove: ({ delta }) => setDrag({ kind: 'key', id: frame.id, objectId: object.id, delta }),
                onEnd: ({ delta }, moved) => {
                  setDrag(null);
                  useAnimation.setState({ keyframe: { objectId: object.id, id: frame.id } });
                  useEditor.setState({ selection: [object.id], panelTab: 'animate' });
                  const target = Math.min(duration, Math.max(0, frame.time + (moved ? delta : 0)));
                  if (moved && delta !== 0) changeKeyframe(object.id, frame.id, { time: target });
                  pause();
                  seekTo(target);
                },
              })
            }
          />
        );
      })}
      <PoseProbe page={page} objectId={object.id} doc={shared.doc} />
    </div>
  );
}

function AudioBar({ clip, track, shared }: { clip: AudioClip; track: ResolvedAudioTrack; shared: Shared }) {
  const { duration, offset, dragger, setDrag, drag, readOnly } = shared;
  const selected = useAnimation((state) => state.audioClip === clip.id);
  const locked = readOnly || track.track.locked;
  const baseStart = clip.start - offset;
  const baseEnd = baseStart + clip.length;
  const { start, end } = dragged(drag, clip.id, baseStart, baseEnd);
  const visibleStart = Math.max(0, start);
  const visibleEnd = Math.min(duration, end);
  const select = () => {
    useEditor.setState({ selection: [], panelTab: 'animate' });
    useAnimation.setState({ audioClip: clip.id });
  };
  const menu = (x: number, y: number, keyboard: boolean) => {
    select();
    openContextMenu(x, y, keyboard, { kind: 'audio', id: clip.id });
  };
  const startDrag = (kind: 'move' | 'start' | 'end') => (event: React.PointerEvent) => {
    if (locked && kind !== 'move') return;
    dragger(event, {
      laneGroup: kind === 'move' ? 'audio' : undefined,
      onMove: ({ delta, lane }) => {
        if (locked) return;
        const snapped = magnetDelta(kind, baseStart, baseEnd, delta, shared, clip.id);
        setDrag({ kind, id: clip.id, audio: true, delta: snapped.delta, lane: kind === 'move' ? lane : null, guide: snapped.guide });
      },
      onEnd: ({ delta, lane }, moved) => {
        setDrag(null);
        select();
        if (!moved || locked) return;
        const snapped = magnetDelta(kind, baseStart, baseEnd, delta, shared, clip.id).delta;
        const targetLane = kind === 'move' && lane && lane !== track.track.id ? lane : undefined;
        if (snapped === 0 && !targetLane) return;
        if (kind === 'move') moveAudioTo(clip.id, clip.start + snapped, targetLane);
        else trimAudioTo(clip.id, kind, offset + (kind === 'start' ? baseStart : baseEnd) + snapped);
      },
      onLongPress: (x, y) => {
        setDrag(null);
        menu(x, y, false);
      },
    });
  };
  const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (isMenuKey(event)) {
      event.preventDefault();
      event.stopPropagation();
      const at = menuAt(event.currentTarget);
      menu(at.x, at.y, true);
      return;
    }
    if (event.key === 'Enter') {
      select();
      return;
    }
    if (locked) return;
    const handled = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === 'Delete' || event.key === 'Backspace') {
      handled();
      deleteAudioById(clip.id, event.shiftKey);
      return;
    }
    if (event.key.toLowerCase() === 's' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      handled();
      splitAudioAt(clip.id);
      return;
    }
    if (event.key.toLowerCase() === 'd' && (event.ctrlKey || event.metaKey)) {
      handled();
      duplicateAudioById(clip.id);
      return;
    }
    const delta = arrowDelta(event);
    if (delta === null) return;
    handled();
    moveAudioTo(clip.id, clip.start + delta, undefined, { id: `audio:${clip.id}` });
  };
  const handleKey = (edge: 'start' | 'end') => (event: KeyboardEvent) => {
    const delta = arrowDelta(event);
    if (delta === null || locked) return;
    event.preventDefault();
    event.stopPropagation();
    trimAudioTo(clip.id, edge, (edge === 'start' ? clip.start : clip.start + clip.length) + delta, { id: `borde-audio:${edge}:${clip.id}` });
  };
  if (visibleEnd <= visibleStart) return null;
  const badges = [speedOf(clip) !== 1 ? t.video.speedValue(speedOf(clip)) : '', clip.reverse ? t.video.reverseBadge : '', clip.muted ? t.video.mutedBadge : ''].filter(Boolean);
  return (
    <div className="contents" data-pista={clip.id}>
      <div
        className={cn('timeline-bar timeline-bar-audio', selected && 'timeline-bar-selected', (clip.muted || track.track.muted) && 'timeline-bar-hidden')}
        style={{ left: pct(visibleStart, duration), width: pct(visibleEnd - visibleStart, duration) }}
        data-barra-audio={clip.id}
      >
        <AudioWave clip={clip} localFrom={visibleStart - start} localTo={visibleEnd - start} />
        {clip.fadeIn > 0 && start >= 0 && <span className="timeline-bar-enter" style={{ width: `${Math.min(100, (clip.fadeIn / Math.max(1, visibleEnd - visibleStart)) * 100)}%` }} aria-hidden />}
        {clip.fadeOut > 0 && end <= duration && <span className="timeline-bar-exit" style={{ width: `${Math.min(100, (clip.fadeOut / Math.max(1, visibleEnd - visibleStart)) * 100)}%` }} aria-hidden />}
        <button
          type="button"
          className="timeline-bar-body"
          aria-label={t.video.audioLabel(clip.name, formatTime(clip.start), formatTime(clip.start + clip.length), badges.join(', '))}
          aria-pressed={selected}
          aria-keyshortcuts="Delete Shift+Delete S Control+D Shift+F10"
          disabled={readOnly}
          onKeyDown={onKey}
          onPointerDown={startDrag('move')}
          onContextMenu={(event) => {
            event.preventDefault();
            menu(event.clientX, event.clientY, false);
          }}
        >
          <span className="timeline-bar-name">
            {clip.name}
            {badges.length > 0 && <span className="timeline-bar-badge"> · {badges.join(' · ')}</span>}
          </span>
        </button>
        {start >= 0 && (
          <span
            role="slider"
            tabIndex={locked ? -1 : 0}
            aria-label={t.animation.clipStartHandle(clip.name)}
            aria-valuemin={0}
            aria-valuemax={clip.sourceDuration}
            aria-valuenow={Math.round(clip.trimStart)}
            className="timeline-handle timeline-handle-start"
            data-asa-audio-inicio={clip.id}
            onKeyDown={handleKey('start')}
            onPointerDown={startDrag('start')}
          />
        )}
        {end <= duration && (
          <span
            role="slider"
            tabIndex={locked ? -1 : 0}
            aria-label={t.animation.clipEndHandle(clip.name)}
            aria-valuemin={100}
            aria-valuemax={clip.sourceDuration}
            aria-valuenow={Math.round(clip.length)}
            className="timeline-handle timeline-handle-end"
            data-asa-audio-final={clip.id}
            onKeyDown={handleKey('end')}
            onPointerDown={startDrag('end')}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Cabecera de una pista. Mejora, bloque 4: el nombre se cambia con doble clic (o «Cambiar nombre»
 * en su menú); Intro guarda, Esc deja el que tenía y un nombre vacío vuelve al automático.
 */
function TrackHead({
  trackId,
  label,
  icon: Icon,
  onMenu,
  onRename,
  readOnly,
  children,
}: {
  trackId: string;
  label: string;
  icon: typeof Play;
  onMenu: (x: number, y: number, keyboard: boolean) => void;
  onRename: (name: string) => void;
  readOnly: boolean;
  children?: ReactNode;
}) {
  const renaming = useAnimation((state) => state.renameTrack === trackId);
  const [draft, setDraft] = useState(label);
  const cancelled = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!renaming) return;
    setDraft(label);
    cancelled.current = false;
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    // Solo al empezar a escribir: el nombre de fuera no pisa lo que se escribe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renaming]);
  const finish = () => {
    useAnimation.setState({ renameTrack: null });
    if (!cancelled.current && draft.trim() !== label) onRename(draft.trim());
  };
  return (
    <div className="timeline-head">
      <button
        type="button"
        className="timeline-head-menu"
        aria-label={t.video.trackOptions(label)}
        aria-haspopup="menu"
        title={t.video.trackOptions(label)}
        onClick={(event) => {
          const at = menuAt(event.currentTarget);
          onMenu(at.x, at.y, event.detail === 0);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          onMenu(event.clientX, event.clientY, false);
        }}
      >
        <Icon size={14} aria-hidden />
      </button>
      {renaming ? (
        <input
          ref={inputRef}
          className="timeline-rename"
          aria-label={t.video.trackNameLabel}
          value={draft}
          maxLength={60}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={finish}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              cancelled.current = true;
              event.currentTarget.blur();
            }
          }}
          data-nombre-pista={trackId}
        />
      ) : (
        <span
          className="timeline-label"
          title={readOnly ? label : t.video.renameHint(label)}
          onDoubleClick={() => !readOnly && useAnimation.setState({ renameTrack: trackId })}
          data-etiqueta-pista={trackId}
        >
          {label}
        </span>
      )}
      <span className="timeline-head-tools">{children}</span>
    </div>
  );
}

function HeadToggle({ label, pressed, onClick, disabled, children, data }: { label: string; pressed: boolean; onClick: () => void; disabled?: boolean; children: ReactNode; data?: string }) {
  return (
    <button type="button" className="timeline-head-toggle" aria-label={label} title={label} aria-pressed={data ? undefined : pressed} disabled={disabled} onClick={onClick} data-cabecera={data}>
      {children}
    </button>
  );
}

function VisualTrackRow({ entry, label, shared, selection, target }: { entry: ResolvedTrack; label: string; shared: Shared; selection: readonly string[]; target: boolean }) {
  const hidden = entry.clips.length > 0 && entry.clips.every((clip) => !clip.visible);
  const locked = entry.clips.length > 0 && entry.clips.every((clip) => clip.locked);
  const Icon = TRACK_ICONS[entry.track.subtitles ? 'subtitles' : entry.track.kind];
  return (
    <div className={cn('timeline-row timeline-row-track', entry.clips.some((clip) => selection.includes(clip.id)) && 'timeline-row-selected')} data-fila-pista={entry.track.id}>
      <TrackHead
        trackId={entry.track.id}
        label={label}
        icon={Icon}
        readOnly={shared.readOnly}
        onRename={(name) => renameVisualTrack(entry.track.id, name)}
        onMenu={(x, y, keyboard) => openContextMenu(x, y, keyboard, { kind: 'track', id: entry.track.id, audio: false })}
      >
        {entry.clips.length === 0 ? (
          // Mejora, bloque 4: una pista vacía se quita con un toque.
          <HeadToggle label={t.video.removeEmptyTrack(label)} pressed={false} disabled={shared.readOnly} onClick={() => removeVisualTrack(entry.track.id)} data="quitar-pista-vacia">
            <X size={13} aria-hidden />
          </HeadToggle>
        ) : (
          <>
            <HeadToggle label={hidden ? t.video.showTrack : t.video.hideTrack} pressed={hidden} disabled={shared.readOnly} onClick={() => setVisualTrackHidden(entry.track.id, !hidden)}>
              {hidden ? <EyeOff size={13} aria-hidden /> : <Eye size={13} aria-hidden />}
            </HeadToggle>
            <HeadToggle label={locked ? t.video.unlockTrack : t.video.lockTrack} pressed={locked} disabled={shared.readOnly} onClick={() => setVisualTrackLocked(entry.track.id, !locked)}>
              {locked ? <Lock size={13} aria-hidden /> : <LockOpen size={13} aria-hidden />}
            </HeadToggle>
          </>
        )}
      </TrackHead>
      <div className={cn('timeline-track timeline-lane', target && 'timeline-lane-target')} data-pista-id={entry.track.id} data-pista-grupo="visual" aria-label={t.video.laneLabel(label, entry.clips.length)} role="group">
        {entry.clips.length === 0 && <span className="timeline-lane-empty">{t.video.emptyTrack}</span>}
        {entry.clips.map((clip) => (
          <ClipBar key={clip.id} object={clip} track={entry} shared={shared} selected={selection.includes(clip.id)} />
        ))}
      </div>
    </div>
  );
}

function AudioTrackRow({ entry, label, shared, target }: { entry: ResolvedAudioTrack; label: string; shared: Shared; target: boolean }) {
  const { track } = entry;
  return (
    <div className="timeline-row timeline-row-track" data-fila-pista={track.id}>
      <TrackHead
        trackId={track.id}
        label={label}
        icon={TRACK_ICONS.audio}
        readOnly={shared.readOnly}
        onRename={(name) => setMusicTrack(track.id, { name: name.slice(0, 200) })}
        onMenu={(x, y, keyboard) => openContextMenu(x, y, keyboard, { kind: 'track', id: track.id, audio: true })}
      >
        <HeadToggle label={t.video.muteTrack} pressed={track.muted} disabled={shared.readOnly} onClick={() => setMusicTrack(track.id, { muted: !track.muted })}>
          {track.muted ? <VolumeX size={13} aria-hidden /> : <Volume2 size={13} aria-hidden />}
        </HeadToggle>
        <HeadToggle label={track.locked ? t.video.unlockTrack : t.video.lockTrack} pressed={track.locked} disabled={shared.readOnly} onClick={() => setMusicTrack(track.id, { locked: !track.locked })}>
          {track.locked ? <Lock size={13} aria-hidden /> : <LockOpen size={13} aria-hidden />}
        </HeadToggle>
      </TrackHead>
      <div className={cn('timeline-track timeline-lane', target && 'timeline-lane-target')} data-pista-id={track.id} data-pista-grupo="audio" aria-label={t.video.laneLabel(label, entry.clips.length)} role="group">
        {entry.clips.map((clip) => (
          <AudioBar key={clip.id} clip={clip} track={entry} shared={shared} />
        ))}
      </div>
    </div>
  );
}

/**
 * Botón de la barra de clips: con texto si `wide`; los demás muestran su nombre cuando la barra es
 * ancha (mejora, bloque 4) y, si no cabe, al pasar o mantener pulsado (etiqueta de la app).
 */
function ToolButton({ label, shortcut, onClick, disabled, children, data, wide = false, short }: { label: string; shortcut?: string; onClick: () => void; disabled?: boolean; children: ReactNode; data?: string; wide?: boolean; short?: string }) {
  return (
    <button type="button" className="timeline-tool" aria-label={label} title={shortcut ? `${label} (${shortcut})` : label} aria-keyshortcuts={shortcut} disabled={disabled} onClick={onClick} data-herramienta={data}>
      {children}
      {wide ? (
        <span className="timeline-tool-label">{label}</span>
      ) : (
        <span className="timeline-tool-label timeline-tool-label-wide" aria-hidden>
          {short ?? label}
        </span>
      )}
    </button>
  );
}

/** Lo elegido en la línea de tiempo: un clip de la página o un audio. */
function useChosen(page: Page | null) {
  const selection = useEditor((state) => state.selection);
  const audioId = useAnimation((state) => state.audioClip);
  const doc = useEditor((state) => state.doc);
  const object = selection.length === 1 && page ? (page.objects.find((item) => item.id === selection[0]) ?? null) : null;
  const audio = !object && audioId ? (doc?.audio ?? []).find((clip) => clip.id === audioId) ?? null : null;
  return { object, audio };
}

function ClipTools({ page, duration, readOnly }: { page: Page; duration: number; readOnly: boolean }) {
  const time = useAnimation((state) => state.time);
  const { object, audio } = useChosen(page);
  const offset = currentOffset();
  const audioTrackLocked = useEditor((state) => (audio ? (state.doc?.audioTracks ?? []).find((track) => track.id === audio.track)?.locked === true : false));
  const locked = readOnly || Boolean(object?.locked) || audioTrackLocked;
  const any = Boolean(object || audio);
  const video = object?.type === 'video' ? object : null;
  const inside = object ? time > clipStart(object) && time < clipEnd(object, duration) : audio ? offset + time > audio.start && offset + time < audio.start + audio.length : false;
  const speedValue = video ? speedOf(video) : audio ? speedOf(audio) : 1;
  const speedId = 'velocidad-clip';
  const run = (visual: (id: string) => void, sound: (id: string) => void) => () => {
    if (object) visual(object.id);
    else if (audio) sound(audio.id);
  };
  return (
    <div className="timeline-tools" role="toolbar" aria-label={t.video.toolsLabel}>
      <ToolButton
        label={t.video.add}
        onClick={() => {
          const button = document.querySelector('[data-herramienta="anadir"]');
          const at = button ? menuAt(button) : { x: 40, y: 40 };
          openContextMenu(at.x, at.y, false, { kind: 'add' });
        }}
        disabled={readOnly}
        data="anadir"
        wide
      >
        <Plus size={15} aria-hidden />
      </ToolButton>
      <span className="timeline-tools-sep" aria-hidden />
      <ToolButton label={t.video.split} shortcut={TIMELINE_SHORTCUTS.split} disabled={locked || !any || !inside} onClick={run((id) => void splitClipAt(id), (id) => void splitAudioAt(id))} data="cortar" short={t.video.toolShort.split}>
        <Scissors size={15} aria-hidden />
      </ToolButton>
      <ToolButton label={t.video.duplicate} disabled={locked || !any} onClick={run(duplicateClipById, duplicateAudioById)} data="duplicar" short={t.video.toolShort.duplicate}>
        <CopyPlus size={15} aria-hidden />
      </ToolButton>
      <ToolButton label={t.video.deleteLeaveGap} disabled={locked || !any} onClick={run((id) => deleteClipById(id, false), (id) => deleteAudioById(id, false))} data="borrar" short={t.video.toolShort.remove}>
        <Trash2 size={15} aria-hidden />
      </ToolButton>
      <ToolButton label={t.video.deleteCloseGap} shortcut={TIMELINE_SHORTCUTS.closeGap} disabled={locked || !any} onClick={run((id) => deleteClipById(id, true), (id) => deleteAudioById(id, true))} data="cerrar-hueco" short={t.video.toolShort.closeGap}>
        <ArrowLeftToLine size={15} aria-hidden />
      </ToolButton>
      <ToolButton label={t.video.freeze} disabled={locked || !video || isFrozen(video) || time < clipStart(video) || time > clipEnd(video, duration)} onClick={() => video && freezeAtPlayhead(video.id)} data="congelar" short={t.video.toolShort.freeze}>
        <Snowflake size={15} aria-hidden />
      </ToolButton>
      <ToolButton label={t.video.separateAudio} disabled={locked || !video || video.muted || isFrozen(video)} onClick={() => video && separateAudioOf(video.id)} data="separar-audio" short={t.video.toolShort.separate}>
        <Split size={15} aria-hidden />
      </ToolButton>
      <label className="timeline-speed" htmlFor={speedId} title={t.video.speed}>
        <Gauge size={15} aria-hidden />
        <span className="sr-only">{t.video.speed}</span>
        <select
          id={speedId}
          className="panel-input timeline-speed-select"
          value={String(speedValue)}
          disabled={locked || (!audio && (!video || isFrozen(video)))}
          onChange={(event) => {
            const value = Number(event.target.value);
            if (video) setSpeed(video.id, value);
            else if (audio) setAudioClipSpeed(audio.id, value);
          }}
          data-velocidad=""
        >
          {!SPEED_PRESETS.some((value) => value === speedValue) && <option value={String(speedValue)}>{t.video.speedValue(speedValue)}</option>}
          {SPEED_PRESETS.map((value) => (
            <option key={value} value={String(value)}>
              {t.video.speedValue(value)}
            </option>
          ))}
        </select>
      </label>
      <span className="timeline-tools-sep" aria-hidden />
      <ToolButton label={t.video.subtitles} onClick={() => useAnimation.setState({ subtitles: true })} data="subtitulos" wide>
        <Subtitles size={15} aria-hidden />
      </ToolButton>
      <ToolButton label={t.pro.momentsTitle} onClick={() => useAnimation.setState({ moments: true })} data="momentos" short={t.pro.momentsTool}>
        <Sparkles size={15} aria-hidden />
      </ToolButton>
    </div>
  );
}

/**
 * Mejora, bloque 3: borde superior para cambiar el alto de la línea de tiempo (ratón, dedo o
 * flechas; doble clic o Inicio vuelve al alto de siempre). Así el lienzo sigue usable a 390 px.
 */
function ResizeHandle({ sectionRef }: { sectionRef: RefObject<HTMLElement | null> }) {
  const height = useAnimation((state) => state.height);
  // Doble toque (dedo o ratón) sin mover: alto de siempre. `dblclick` no llega porque el arrastre
  // evita el comportamiento por omisión del puntero.
  const lastTap = useRef(0);
  const current = () => sectionRef.current?.getBoundingClientRect().height ?? MIN_TIMELINE_HEIGHT;
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startY = event.clientY;
    const start = current();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    let moved = false;
    const move = (moveEvent: PointerEvent) => {
      if (Math.abs(moveEvent.clientY - startY) < 3 && !moved) return;
      moved = true;
      setTimelineHeight(start + (startY - moveEvent.clientY));
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      const now = performance.now();
      if (!moved && now - lastTap.current < 350) {
        setTimelineHeight(null);
        lastTap.current = 0;
      } else lastTap.current = moved ? 0 : now;
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 96 : 24;
    if (event.key === 'ArrowUp') setTimelineHeight(current() + step);
    else if (event.key === 'ArrowDown') setTimelineHeight(current() - step);
    else if (event.key === 'Home') setTimelineHeight(null);
    else if (event.key === 'End') setTimelineHeight(maxTimelineHeight(window.innerHeight));
    else return;
    event.preventDefault();
  };
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={t.video.resize}
      aria-valuemin={MIN_TIMELINE_HEIGHT}
      aria-valuemax={typeof window === 'undefined' ? undefined : maxTimelineHeight(window.innerHeight)}
      aria-valuenow={height ?? undefined}
      title={t.video.resizeHint}
      tabIndex={0}
      className="timeline-resize"
      onPointerDown={onPointerDown}
      onDoubleClick={() => setTimelineHeight(null)}
      onKeyDown={onKeyDown}
      data-redimensionar-linea=""
    />
  );
}

export default function Timeline() {
  const doc = useEditor((state) => state.doc);
  const page = useEditor((state) => currentPage(state));
  const selection = useEditor((state) => state.selection);
  const readOnly = useEditor((state) => state.readOnly);
  const playing = useAnimation((state) => state.playing);
  const time = useAnimation((state) => state.time);
  const zoom = useAnimation((state) => state.zoom);
  const magnet = useAnimation((state) => state.magnet);
  const beatSnap = useAnimation((state) => state.beatSnap);
  const videoMode = useAnimation((state) => state.videoMode);
  const collapsed = useAnimation((state) => state.collapsed);
  const height = useAnimation((state) => state.height);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ time: number; x: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [trackWidth, setTrackWidth] = useState(600);
  const duration = page ? pageDuration(page) : 5000;
  const dragger = useDragger(trackRef, duration);

  const offset = useMemo(() => {
    if (!doc || !page) return 0;
    return pageOffsets(doc)[doc.pages.findIndex((item) => item.id === page.id)] ?? 0;
  }, [doc, page]);
  const visualTracks = useMemo(() => (page ? resolveTracks(page) : []), [page]);
  const audioTracks = useMemo(() => (doc ? resolveAudioTracks(doc) : []), [doc]);
  const labels = useMemo(() => trackLabels(visualTracks), [visualTracks]);

  // El cabezal nunca queda fuera de la página.
  useEffect(() => {
    if (time > duration) useAnimation.setState({ time: duration });
  }, [time, duration]);

  // Ancho de la regla (con el zoom), para las marcas y el imán.
  useEffect(() => {
    const element = trackRef.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(() => setTrackWidth(element.getBoundingClientRect().width));
    observer.observe(element);
    setTrackWidth(element.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, [page?.id]);

  // Al acercar con la rueda, el instante bajo el puntero se queda donde estaba.
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    const track = trackRef.current;
    const wanted = anchor.current;
    if (!scroll || !track || !wanted) return;
    anchor.current = null;
    const rect = track.getBoundingClientRect();
    const x = rect.left + (wanted.time / duration) * rect.width;
    scroll.scrollLeft += x - wanted.x;
  }, [zoom, duration]);

  // Mientras se reproduce, el cabezal no se sale de lo visible.
  useEffect(() => {
    if (!playing || zoom === 1) return;
    const scroll = scrollRef.current;
    const track = trackRef.current;
    if (!scroll || !track) return;
    const rect = track.getBoundingClientRect();
    const view = scroll.getBoundingClientRect();
    const x = rect.left + (time / duration) * rect.width;
    if (x > view.right - 24 || x < view.left + 120) scroll.scrollLeft += x - (view.left + view.width / 3);
  }, [time, playing, zoom, duration]);

  // S corta y Mayús + Supr borra cerrando el hueco, aunque el foco no esté en la línea de tiempo.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="menu"], dialog') || document.querySelector('dialog[open]')) return;
      if (target?.closest('[data-linea-tiempo] .timeline-bar-body')) return;
      const state = useEditor.getState();
      const current = currentPage(state);
      const audioId = useAnimation.getState().audioClip;
      const object = state.selection.length === 1 ? current?.objects.find((item) => item.id === state.selection[0]) : undefined;
      if (event.key.toLowerCase() === 's' && !event.shiftKey) {
        if (object && !object.locked) splitClipAt(object.id);
        else if (!object && audioId) splitAudioAt(audioId);
        else return;
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && event.shiftKey) {
        if (object && !object.locked) deleteClipById(object.id, true);
        else if (!object && audioId) deleteAudioById(audioId, true);
        else return;
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && !object && audioId && state.selection.length === 0) {
        deleteAudioById(audioId, false);
      } else return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const spans = useMemo(() => {
    const list: { id: string; start: number; end: number }[] = [];
    for (const entry of visualTracks) for (const clip of entry.clips) list.push({ id: clip.id, start: clipStart(clip), end: isOpenEnded(clip) ? duration : clipEnd(clip, duration) });
    for (const entry of audioTracks) for (const clip of entry.clips) list.push({ id: clip.id, start: clip.start - offset, end: clip.start - offset + clip.length });
    return list;
  }, [visualTracks, audioTracks, duration, offset]);

  // Mejora, bloque 7: golpes de la música en esta página (marcas en la regla e imán).
  const beats = useMemo(() => (doc && page ? pageBeatTimes(doc.audio ?? [], offset, duration) : []), [doc, page, offset, duration]);
  const points = useCallback(
    (except: string) => snapPoints(spans, except, [0, duration, useAnimation.getState().time, ...(useAnimation.getState().beatSnap ? beats : [])]),
    [spans, duration, beats],
  );

  const zoomBy = useCallback(
    (factor: number, clientX?: number) => {
      const track = trackRef.current;
      if (track) {
        const rect = track.getBoundingClientRect();
        const x = clientX ?? Math.min(Math.max(rect.left, rect.left + (useAnimation.getState().time / duration) * rect.width), rect.right);
        anchor.current = { time: ((x - rect.left) / rect.width) * duration, x };
      }
      setTimelineZoom(useAnimation.getState().zoom * factor);
    },
    [duration],
  );

  // Ctrl + rueda acerca o aleja (escucha propia: la de React es pasiva y no puede evitar el zoom de la página).
  const zoomRef = useRef(zoomBy);
  zoomRef.current = zoomBy;
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return undefined;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoomRef.current(event.deltaY < 0 ? 1.25 : 0.8, event.clientX);
    };
    scroll.addEventListener('wheel', onWheel, { passive: false });
    return () => scroll.removeEventListener('wheel', onWheel);
  }, [page?.id]);

  if (!doc || !page) return null;
  const shared: Shared = { doc, page, duration, offset, drag, setDrag, dragger, readOnly, points, threshold: (MAGNET_PX / Math.max(1, trackWidth)) * duration };
  const formatId = matchFormat(doc.width, doc.height);
  const guide = drag && drag.kind !== 'key' ? drag.guide : null;
  const targetLane = drag && drag.kind === 'move' ? drag.lane : null;
  const topFirst = [...visualTracks].reverse();
  const audioLabels = new Map(audioTracks.map((entry, index) => [entry.track.id, entry.track.name || t.video.trackName('audio', index + 1)]));

  return (
    <section
      ref={sectionRef}
      className={cn('timeline', collapsed && 'timeline-collapsed')}
      style={height !== null && !collapsed ? { height, maxHeight: 'none' } : undefined}
      aria-label={t.animation.timeline}
      data-linea-tiempo=""
      data-plegada={collapsed || undefined}
    >
      {!collapsed && <ResizeHandle sectionRef={sectionRef} />}
      <div className="timeline-top">
        <button type="button" className="timeline-play" aria-label={playing ? t.animation.pause : t.animation.play} title={playing ? t.animation.pause : t.animation.play} onClick={togglePlay} data-reproducir="">
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
        </button>
        <button
          type="button"
          className="timeline-icon"
          aria-label={t.animation.toStart}
          title={t.animation.toStart}
          onClick={() => {
            pause();
            seekTo(0);
          }}
        >
          <SkipBack size={15} aria-hidden />
        </button>
        <p className="timeline-time" data-tiempo-cabezal="">
          <span className="tabular-nums">{formatTime(time)}</span>
          <span className="text-muted"> / {formatTime(duration)}</span>
        </p>
        {videoMode && (
          <span className="chip hidden sm:inline-flex" title={t.pro.videoModeHint} data-modo-video="">
            {t.pro.videoMode}
          </span>
        )}
        {/* En pantallas angostas la duración, el formato y el zoom van tras «Ajustes» (bloque 3). */}
        <button
          type="button"
          className={cn('timeline-icon timeline-settings-toggle', settingsOpen && 'timeline-icon-on')}
          aria-label={t.video.settings}
          title={t.video.settings}
          aria-expanded={settingsOpen}
          aria-controls="ajustes-linea-tiempo"
          hidden={collapsed}
          onClick={() => setSettingsOpen((value) => !value)}
          data-ajustes-linea=""
        >
          <SlidersHorizontal size={15} aria-hidden />
        </button>
        <div id="ajustes-linea-tiempo" className={cn('timeline-settings', settingsOpen && 'timeline-settings-open')} hidden={collapsed}>
        <div className="timeline-duration">
          <NumberField
            label={t.animation.pageDuration}
            value={duration / 1000}
            min={0.5}
            max={600}
            digits={1}
            suffix={t.animation.seconds}
            disabled={readOnly}
            onCommit={(seconds) => setPageDuration(page.id, seconds * 1000)}
          />
        </div>
        <div className="timeline-format">
          <label htmlFor="formato-video" className="field-label">
            {t.video.format}
          </label>
          <select id="formato-video" className="panel-input" value={formatId ?? 'propio'} disabled={readOnly} onChange={(event) => setVideoFormat(event.target.value as VideoFormatId)} data-formato="">
            {!formatId && (
              <option value="propio" disabled>
                {t.video.formatCustom(doc.width, doc.height)}
              </option>
            )}
            {VIDEO_FORMATS.map((format) => (
              <option key={format.id} value={format.id}>
                {t.video.formats[format.id] ?? format.id}
              </option>
            ))}
          </select>
        </div>
        <div className="timeline-zoom" role="group" aria-label={t.video.zoomLabel}>
          <button type="button" className="timeline-icon" aria-label={t.video.zoomOut} title={t.video.zoomOut} disabled={zoom <= 1} onClick={() => zoomBy(1 / 1.5)} data-alejar="">
            <ZoomOut size={15} aria-hidden />
          </button>
          <span className="timeline-zoom-value tabular-nums" aria-live="polite" data-zoom-linea="">
            {t.video.zoomValue(zoom)}
          </span>
          <button type="button" className="timeline-icon" aria-label={t.video.zoomIn} title={t.video.zoomIn} disabled={zoom >= 40} onClick={() => zoomBy(1.5)} data-acercar="">
            <ZoomIn size={15} aria-hidden />
          </button>
          <button type="button" className="timeline-icon" aria-label={t.video.zoomFit} title={t.video.zoomFit} disabled={zoom === 1} onClick={() => setTimelineZoom(1)}>
            <Maximize2 size={15} aria-hidden />
          </button>
          <button type="button" className={cn('timeline-icon', magnet && 'timeline-icon-on')} aria-label={t.video.magnet} title={t.video.magnet} aria-pressed={magnet} onClick={() => useAnimation.setState({ magnet: !magnet })} data-iman="">
            <Magnet size={15} aria-hidden />
          </button>
          <button
            type="button"
            className={cn('timeline-icon', beatSnap && magnet && 'timeline-icon-on')}
            aria-label={t.pro.beatSnap}
            title={`${t.pro.beatSnap}. ${t.pro.beatSnapHint}`}
            aria-pressed={beatSnap && magnet}
            disabled={!magnet}
            onClick={() => useAnimation.setState({ beatSnap: !beatSnap })}
            data-iman-golpes=""
          >
            <Activity size={15} aria-hidden />
          </button>
        </div>
        </div>
        <button
          type="button"
          className="timeline-icon ml-auto"
          aria-label={collapsed ? t.video.expand : t.video.collapse}
          title={collapsed ? t.video.expand : t.video.collapse}
          aria-expanded={!collapsed}
          onClick={() => useAnimation.setState({ collapsed: !collapsed })}
          data-plegar-linea=""
        >
          {collapsed ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
        </button>
        <button
          type="button"
          className="timeline-icon"
          aria-label={t.animation.closeTimeline}
          title={t.animation.closeTimeline}
          onClick={() => {
            exitPreview();
            useAnimation.setState({ open: false });
          }}
        >
          <X size={16} aria-hidden />
        </button>
      </div>
      <div className="timeline-body" hidden={collapsed}>
        <ClipTools page={page} duration={duration} readOnly={readOnly} />
      </div>
      <div className="timeline-scroll" ref={scrollRef} hidden={collapsed}>
        <div className="timeline-grid" style={zoom > 1 ? { width: `calc(var(--timeline-head) + (100% - var(--timeline-head)) * ${zoom})` } : undefined}>
          <div className="timeline-row timeline-row-ruler">
            <span className="timeline-head timeline-head-ruler" aria-hidden />
            <div className="timeline-track" ref={trackRef}>
              <Ruler duration={duration} trackRef={trackRef} width={trackWidth} beats={beats} />
            </div>
          </div>
          {topFirst.length === 0 && <p className="timeline-empty">{t.animation.noObjects}</p>}
          {topFirst.map((entry) => (
            <VisualTrackRow key={entry.track.id} entry={entry} label={labels.get(entry.track.id) ?? ''} shared={shared} selection={selection} target={targetLane === entry.track.id} />
          ))}
          {audioTracks.length > 0 && <p className="timeline-section">{t.animation.audioTrack}</p>}
          {audioTracks.map((entry) => (
            <AudioTrackRow key={entry.track.id} entry={entry} label={audioLabels.get(entry.track.id) ?? ''} shared={shared} target={targetLane === entry.track.id} />
          ))}
          <div className="timeline-playhead-layer" aria-hidden>
            <span className="timeline-head-spacer" />
            <div className="relative">
              <Playhead duration={duration} />
              {guide !== null && <div className="timeline-snap-guide" style={{ left: pct(guide, duration) }} data-guia-iman="" />}
            </div>
          </div>
        </div>
      </div>
      <SubtitlesDialog />
      <MediaPickerDialog />
      <MomentsHost />
    </section>
  );
}
