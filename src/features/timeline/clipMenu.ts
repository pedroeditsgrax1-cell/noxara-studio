// Menú del clic derecho de la línea de tiempo (mejora, bloque 2): sobre un clip, un audio, una
// pista o una transición, y el menú «Añadir». Usa el mismo menú propio que el lienzo (teclado,
// submenús, atajos visibles); cada acción es un paso de deshacer.
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Blend,
  CopyPlus,
  Crop,
  Eye,
  EyeOff,
  Film,
  Gauge,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Music,
  Pause,
  Pencil,
  Rewind,
  Scissors,
  Shapes,
  SlidersHorizontal,
  Split,
  Subtitles,
  Trash2,
  Type,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react';
import { CLIP_TRANSITIONS, FRAMINGS, SPEED_PRESETS, pageDuration, type ClipTransitionType, type DocumentObject, type FramingMode, type TrackKind } from '../../core/document/model';
import { isFrozen, speedOf } from '../../core/video/clip-media';
import { resolveAudioTracks } from '../../core/video/audio-tracks';
import { clipEnd, clipStart, previousClip, resolveTracks } from '../../core/video/tracks';
import { t } from '../../i18n/es-MX';
import { useAnimation } from '../../state/animation';
import type { MenuTarget } from '../../state/editor/context-menu';
import { currentPage, useEditor } from '../../state/editor/store';
import {
  addMusicTrack,
  addSubtitle,
  addTextClip,
  addVisualTrack,
  currentOffset,
  deleteAudioById,
  deleteClipById,
  duplicateAudioById,
  duplicateClipById,
  freezeAtPlayhead,
  moveAudioTo,
  moveClipTo,
  moveMusicTrack,
  moveVisualTrack,
  patchAudio,
  removeMusicTrack,
  removeVisualTrack,
  separateAudioOf,
  setAudioClipSpeed,
  setClipMuted,
  setFraming,
  setMusicTrack,
  setReverse,
  setSpeed,
  setTransition,
  setVisualTrackHidden,
  setVisualTrackLocked,
  splitAudioAt,
  splitClipAt,
} from '../../state/editor/video';
import type { MenuEntry } from '../editor/ContextMenu';
import { SHORTCUT_LABELS } from '../editor/shortcuts';

export const TIMELINE_SHORTCUTS = { split: 'S', closeGap: 'Mayús+Supr' } as const;

const DEFAULT_TRANSITION_MS = 500;
const TRANSITION_TIMES = [300, 500, 1000, 2000] as const;
const FADE_TIMES = [0, 500, 1000, 2000] as const;
const sep = (id: string): MenuEntry => ({ kind: 'separator', id });

export const TRACK_ICONS: Record<TrackKind | 'audio' | 'subtitles', LucideIcon> = {
  video: Film,
  image: ImageIcon,
  text: Type,
  elements: Shapes,
  audio: Music,
  subtitles: Subtitles,
};

/** Abre el panel del clip elegido. */
function openPanel(id: string): void {
  useEditor.setState({ selection: [id], panelOpen: true, panelTab: 'animate' });
}

function speedItems(current: number, apply: (speed: number) => void): MenuEntry[] {
  return SPEED_PRESETS.map((value) => ({ kind: 'check', id: `velocidad-${value}`, label: t.video.speedValue(value), checked: Math.abs(current - value) < 0.001, run: () => apply(value) }));
}

function clipMenu(object: DocumentObject): MenuEntry[] {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!page) return [];
  const readOnly = state.readOnly || object.locked;
  const time = useAnimation.getState().time;
  const duration = pageDuration(page);
  const inside = time > clipStart(object) && time < clipEnd(object, duration);
  const video = object.type === 'video' ? object : null;
  const framed = object.type === 'video' || object.type === 'image' ? object : null;
  const tracks = resolveTracks(page);
  const index = tracks.findIndex((entry) => entry.clips.some((clip) => clip.id === object.id));
  const previous = previousClip(page, object.id);
  const move = (direction: 1 | -1) => {
    const target = tracks[index + direction];
    if (target) moveClipTo(object.id, clipStart(object), target.track.id);
  };
  const items: MenuEntry[] = [
    { kind: 'action', id: 'cortar-cabezal', label: t.video.split, icon: Scissors, shortcut: TIMELINE_SHORTCUTS.split, disabled: readOnly || !inside, run: () => splitClipAt(object.id) },
    { kind: 'action', id: 'duplicar-clip', label: t.video.duplicate, icon: CopyPlus, shortcut: SHORTCUT_LABELS.duplicate, disabled: readOnly, run: () => duplicateClipById(object.id) },
    { kind: 'action', id: 'borrar-clip', label: t.video.deleteLeaveGap, icon: Trash2, shortcut: SHORTCUT_LABELS.delete, disabled: readOnly, run: () => deleteClipById(object.id, false) },
    { kind: 'action', id: 'borrar-cerrar', label: t.video.deleteCloseGap, icon: Trash2, shortcut: TIMELINE_SHORTCUTS.closeGap, disabled: readOnly, run: () => deleteClipById(object.id, true) },
  ];
  if (video) {
    items.push(
      sep('v'),
      { kind: 'submenu', id: 'velocidad', label: t.video.speed, icon: Gauge, disabled: readOnly || isFrozen(video), items: speedItems(speedOf(video), (value) => setSpeed(video.id, value)) },
      { kind: 'check', id: 'invertir', label: t.video.reverse, icon: Rewind, checked: Boolean(video.reverse), disabled: readOnly || isFrozen(video), run: () => setReverse(video.id, !video.reverse) },
      { kind: 'action', id: 'congelar', label: t.video.freeze, icon: Pause, disabled: readOnly || isFrozen(video) || time < clipStart(video) || time > clipEnd(video, duration), run: () => freezeAtPlayhead(video.id) },
      { kind: 'action', id: 'separar-audio', label: t.video.separateAudio, icon: Split, disabled: readOnly || video.muted || isFrozen(video), run: () => separateAudioOf(video.id) },
      { kind: 'check', id: 'silenciar-clip', label: t.video.mute, icon: VolumeX, checked: video.muted, disabled: readOnly, run: () => setClipMuted(video.id, !video.muted) },
    );
  }
  items.push(sep('t'), {
    kind: 'submenu',
    id: 'transicion',
    label: t.video.transition,
    icon: Blend,
    disabled: readOnly || !previous,
    items: transitionItems(object),
  });
  if (framed) {
    items.push({
      kind: 'submenu',
      id: 'encuadre',
      label: t.video.framing,
      icon: Crop,
      disabled: readOnly,
      items: [
        { kind: 'check', id: 'encuadre-libre', label: t.video.framings.free, checked: !framed.framing, run: () => setFraming(framed.id, null) },
        ...FRAMINGS.map((mode: FramingMode): MenuEntry => ({ kind: 'check', id: `encuadre-${mode}`, label: t.video.framings[mode], checked: framed.framing?.mode === mode, run: () => setFraming(framed.id, mode) })),
      ],
    });
  }
  items.push(
    sep('p'),
    { kind: 'action', id: 'pista-arriba', label: t.video.toTrackAbove, icon: ArrowUpToLine, disabled: readOnly || index >= tracks.length - 1, run: () => move(1) },
    { kind: 'action', id: 'pista-abajo', label: t.video.toTrackBelow, icon: ArrowDownToLine, disabled: readOnly || index <= 0, run: () => move(-1) },
    { kind: 'action', id: 'propiedades', label: t.video.properties, icon: SlidersHorizontal, run: () => openPanel(object.id) },
  );
  return items;
}

function transitionItems(object: DocumentObject): MenuEntry[] {
  const current = object.transition ?? null;
  const set = (type: ClipTransitionType | null, duration = current?.duration ?? DEFAULT_TRANSITION_MS) => setTransition(object.id, type ? { type, duration } : null);
  return [
    { kind: 'check', id: 'transicion-ninguna', label: t.animation.noneFem, checked: !current, run: () => set(null) },
    ...CLIP_TRANSITIONS.map((type): MenuEntry => ({ kind: 'check', id: `transicion-${type}`, label: t.video.transitions[type], checked: current?.type === type, run: () => set(type) })),
    sep('d'),
    { kind: 'heading', id: 'duracion', label: t.video.transitionDuration },
    ...TRANSITION_TIMES.map((ms): MenuEntry => ({
      kind: 'check',
      id: `transicion-${ms}`,
      label: t.video.seconds(ms / 1000),
      checked: current?.duration === ms,
      disabled: !current,
      run: () => current && set(current.type, ms),
    })),
  ];
}

function audioMenu(id: string): MenuEntry[] {
  const state = useEditor.getState();
  const doc = state.doc;
  if (!doc) return [];
  const tracks = resolveAudioTracks(doc);
  const index = tracks.findIndex((entry) => entry.clips.some((clip) => clip.id === id));
  const track = tracks[index];
  const clip = track?.clips.find((item) => item.id === id);
  if (!clip || !track) return [];
  const readOnly = state.readOnly || track.track.locked;
  const now = currentOffset() + useAnimation.getState().time;
  const inside = now > clip.start && now < clip.start + clip.length;
  const move = (direction: 1 | -1) => {
    const target = tracks[index + direction];
    if (target) moveAudioTo(id, clip.start, target.track.id);
  };
  return [
    { kind: 'action', id: 'cortar-cabezal', label: t.video.split, icon: Scissors, shortcut: TIMELINE_SHORTCUTS.split, disabled: readOnly || !inside, run: () => splitAudioAt(id) },
    { kind: 'action', id: 'duplicar-clip', label: t.video.duplicate, icon: CopyPlus, shortcut: SHORTCUT_LABELS.duplicate, disabled: readOnly, run: () => duplicateAudioById(id) },
    { kind: 'action', id: 'borrar-clip', label: t.video.deleteLeaveGap, icon: Trash2, shortcut: SHORTCUT_LABELS.delete, disabled: readOnly, run: () => deleteAudioById(id, false) },
    { kind: 'action', id: 'borrar-cerrar', label: t.video.deleteCloseGap, icon: Trash2, shortcut: TIMELINE_SHORTCUTS.closeGap, disabled: readOnly, run: () => deleteAudioById(id, true) },
    sep('v'),
    { kind: 'submenu', id: 'velocidad', label: t.video.speed, icon: Gauge, disabled: readOnly, items: speedItems(speedOf(clip), (value) => setAudioClipSpeed(id, value)) },
    { kind: 'check', id: 'invertir', label: t.video.reverse, icon: Rewind, checked: Boolean(clip.reverse), disabled: readOnly, run: () => patchAudio(id, { reverse: !clip.reverse }) },
    { kind: 'check', id: 'silenciar-clip', label: t.video.mute, icon: VolumeX, checked: Boolean(clip.muted), disabled: readOnly, run: () => patchAudio(id, { muted: !clip.muted }) },
    {
      kind: 'submenu',
      id: 'fundidos',
      label: t.video.fades,
      icon: Volume2,
      disabled: readOnly,
      items: FADE_TIMES.map((ms): MenuEntry => ({
        kind: 'check',
        id: `fundido-${ms}`,
        label: ms === 0 ? t.video.noFades : t.video.fadesOf(ms / 1000),
        checked: clip.fadeIn === ms && clip.fadeOut === ms,
        run: () => patchAudio(id, { fadeIn: ms, fadeOut: ms }),
      })),
    },
    sep('p'),
    { kind: 'action', id: 'pista-arriba', label: t.video.toTrackAbove, icon: ArrowUpToLine, disabled: readOnly || index <= 0, run: () => move(-1) },
    { kind: 'action', id: 'pista-abajo', label: t.video.toTrackBelow, icon: ArrowDownToLine, disabled: readOnly || index >= tracks.length - 1, run: () => move(1) },
    {
      kind: 'action',
      id: 'propiedades',
      label: t.video.properties,
      icon: SlidersHorizontal,
      run: () => {
        useEditor.setState({ selection: [], panelOpen: true, panelTab: 'animate' });
        useAnimation.setState({ audioClip: id });
      },
    },
  ];
}

function trackMenu(id: string, audio: boolean): MenuEntry[] {
  const state = useEditor.getState();
  const page = currentPage(state);
  const doc = state.doc;
  if (!page || !doc) return [];
  const readOnly = state.readOnly;
  if (audio) {
    const tracks = resolveAudioTracks(doc);
    const index = tracks.findIndex((entry) => entry.track.id === id);
    const track = tracks[index]?.track;
    if (!track) return [];
    return [
      { kind: 'action', id: 'renombrar-pista', label: t.video.renameTrack, icon: Pencil, disabled: readOnly, run: () => useAnimation.setState({ renameTrack: id }) },
      { kind: 'check', id: 'silenciar-pista', label: t.video.muteTrack, icon: VolumeX, checked: track.muted, disabled: readOnly, run: () => setMusicTrack(id, { muted: !track.muted }) },
      { kind: 'check', id: 'bloquear-pista', label: t.video.lockTrack, icon: Lock, checked: track.locked, disabled: readOnly, run: () => setMusicTrack(id, { locked: !track.locked }) },
      sep('o'),
      { kind: 'action', id: 'subir-pista', label: t.video.trackUp, icon: ArrowUpToLine, disabled: readOnly || index <= 0, run: () => moveMusicTrack(id, -1) },
      { kind: 'action', id: 'bajar-pista', label: t.video.trackDown, icon: ArrowDownToLine, disabled: readOnly || index >= tracks.length - 1, run: () => moveMusicTrack(id, 1) },
      sep('q'),
      { kind: 'action', id: 'quitar-pista', label: t.video.removeTrack, icon: Trash2, disabled: readOnly, run: () => removeMusicTrack(id) },
    ];
  }
  const tracks = resolveTracks(page);
  const index = tracks.findIndex((entry) => entry.track.id === id);
  const entry = tracks[index];
  if (!entry) return [];
  const hidden = entry.clips.length > 0 && entry.clips.every((clip) => !clip.visible);
  const locked = entry.clips.length > 0 && entry.clips.every((clip) => clip.locked);
  return [
    { kind: 'action', id: 'renombrar-pista', label: t.video.renameTrack, icon: Pencil, disabled: readOnly, run: () => useAnimation.setState({ renameTrack: id }) },
    { kind: 'action', id: 'ocultar-pista', label: hidden ? t.video.showTrack : t.video.hideTrack, icon: hidden ? Eye : EyeOff, disabled: readOnly || entry.clips.length === 0, run: () => setVisualTrackHidden(id, !hidden) },
    { kind: 'action', id: 'bloquear-pista', label: locked ? t.video.unlockTrack : t.video.lockTrack, icon: locked ? LockOpen : Lock, disabled: readOnly || entry.clips.length === 0, run: () => setVisualTrackLocked(id, !locked) },
    sep('o'),
    { kind: 'action', id: 'subir-pista', label: t.video.trackUp, icon: ArrowUpToLine, disabled: readOnly || index >= tracks.length - 1, run: () => moveVisualTrack(id, 1) },
    { kind: 'action', id: 'bajar-pista', label: t.video.trackDown, icon: ArrowDownToLine, disabled: readOnly || index <= 0, run: () => moveVisualTrack(id, -1) },
    sep('q'),
    { kind: 'action', id: 'quitar-pista', label: t.video.removeTrack, icon: Trash2, disabled: readOnly, run: () => removeVisualTrack(id) },
  ];
}

function addMenu(): MenuEntry[] {
  const readOnly = useEditor.getState().readOnly;
  return [
    // Mejora, bloque 4: por omisión al final de su pista; aparte, en el cabezal.
    {
      kind: 'action',
      id: 'anadir-medio',
      label: t.video.addMedia,
      icon: Film,
      disabled: readOnly,
      run: () => {
        useAnimation.setState({ placeAt: 'end' });
        useEditor.setState({ mediaPicker: true });
      },
    },
    {
      kind: 'action',
      id: 'anadir-medio-cabezal',
      label: t.video.addMediaAtPlayhead,
      icon: Film,
      disabled: readOnly,
      run: () => {
        useAnimation.setState({ placeAt: 'playhead' });
        useEditor.setState({ mediaPicker: true });
      },
    },
    { kind: 'action', id: 'anadir-texto', label: t.video.addText, icon: Type, disabled: readOnly, run: addTextClip },
    { kind: 'action', id: 'anadir-subtitulo', label: t.video.addSubtitle, icon: Subtitles, disabled: readOnly, run: () => void addSubtitle() },
    sep('p'),
    { kind: 'heading', id: 'pistas', label: t.video.newTrack },
    ...(['video', 'image', 'text', 'elements'] as const).map((kind): MenuEntry => ({ kind: 'action', id: `pista-${kind}`, label: t.video.trackKinds[kind], icon: TRACK_ICONS[kind], disabled: readOnly, run: () => void addVisualTrack(kind) })),
    { kind: 'action', id: 'pista-audio', label: t.video.trackKinds.audio, icon: Music, disabled: readOnly, run: () => void addMusicTrack() },
  ];
}

/** Menú de la línea de tiempo según dónde se abrió. */
export function buildTimelineMenu(target: Exclude<MenuTarget, { kind: 'canvas' }>): { label: string; items: MenuEntry[] } {
  switch (target.kind) {
    case 'clip': {
      const object = currentPage(useEditor.getState())?.objects.find((item) => item.id === target.id);
      return { label: t.video.clipMenu(object?.name ?? ''), items: object ? clipMenu(object) : [] };
    }
    case 'audio': {
      const clip = useEditor.getState().doc?.audio?.find((item) => item.id === target.id);
      return { label: t.video.clipMenu(clip?.name ?? ''), items: audioMenu(target.id) };
    }
    case 'track':
      return { label: t.video.trackMenu, items: trackMenu(target.id, target.audio) };
    case 'transition': {
      const object = currentPage(useEditor.getState())?.objects.find((item) => item.id === target.id);
      return { label: t.video.transition, items: object ? transitionItems(object) : [] };
    }
    case 'add':
      return { label: t.video.add, items: addMenu() };
  }
}
