// Validación estricta de documentos que llegan de fuera (.noxara).
// Reconstruye el objeto campo a campo: lo desconocido se descarta.
import { NoxaraError } from '../errors';
import { SAFE_ID } from '../ids';
import { adjustments as parseAdjustments, crop as parseCrop, filter as parseFilter, parsePhotoEdit } from '../photo/validate';
import { isPatternId, isTextureId } from './patterns';
import {
  DEFAULT_PAGE_MS,
  DOCUMENT_SCHEMA_VERSION,
  EASINGS,
  EMPHASIS_TYPES,
  FRAME_SHAPES,
  MAX_AUDIO_CLIPS,
  MAX_EFFECT_MS,
  MAX_KEYFRAMES,
  MAX_KEY_SCALE,
  MAX_PAGE_MS,
  MIN_EFFECT_MS,
  MIN_KEY_SCALE,
  MIN_PAGE_MS,
  MOTION_DIRECTIONS,
  MOTION_TYPES,
  type AudioClip,
  type AudioTrack,
  type ChromaKey,
  type ClipFraming,
  type ClipLook,
  type ClipTransition,
  type Track,
  CLIP_TRANSITIONS,
  CLIP_EFFECTS,
  LEGACY_CLIP_TRANSITIONS,
  MAX_BEATS,
  MAX_CLIP_EFFECTS,
  MIN_DUCK_LEVEL,
  PRO_VIDEO_SINCE,
  type ClipEffect,
  FRAMINGS,
  MAX_AUDIO_TRACKS,
  MAX_SPEED,
  MAX_TRACKS,
  MIN_SPEED,
  TRACK_KINDS,
  type EmphasisEffect,
  type Keyframe,
  type MotionEffect,
  type ObjectAnimation,
  MAX_NOTES,
  MAX_TRANSITION_MS,
  MIN_TRANSITION_MS,
  PAGE_NUMBER_FORMATS,
  TRANSITION_TYPES,
  VIDEO_KINDS_SINCE,
  TEXT_STYLE_SINCE,
  KEEP_PITCH_SINCE,
  MAX_BOX_EM,
  MAX_HIGHLIGHT_WORDS,
  type TextBoxStyle,
  type TextHighlight,
  assetIdFromRef,
  defaultTransition,
  walkObjects,
  type DesignKind,
  type DocumentObject,
  type GradientPaint,
  type Guide,
  type LineCap,
  type NoxaraDocument,
  type Page,
  type PageBackground,
  type BaseObject,
  type Shadow,
  type ShapeStyle,
  type VectorPart,
} from './model';
import { MAX_INNER_RATIO, MAX_POINTS, MAX_SIDES, MIN_INNER_RATIO, MIN_POINTS, MIN_SIDES } from './vector';
import { UNITS, checkPixelSize, type Unit } from './units';

const MAX_PAGES = 500;
const MAX_OBJECTS_PER_PAGE = 5000;
const MAX_GROUP_DEPTH = 16;
const MAX_GUIDES_PER_PAGE = 500;
const MAX_NAME = 200;
const MAX_TEXT = 20000;
const MAX_COORD = 1_000_000;
const MAX_PARTS = 2000;
const MAX_PATH = 400_000;
const MAX_VIEW = 1_000_000;
const MAX_TILE_SCALE = 16;
/** Solo órdenes de trazado de SVG y números: un `d` no puede llevar nada más. */
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]*$/;
const LINE_CAPS: readonly LineCap[] = ['none', 'arrow', 'triangle', 'circle'];
const COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
// Familias tipográficas: solo letras, números, espacios y guiones.
const FONT_FAMILY = /^[\p{L}\p{N} _-]{1,80}$/u;
const KINDS: readonly DesignKind[] = [
  'square',
  'post',
  'story',
  'video',
  'thumbnail',
  'cover',
  'presentation',
  'poster',
  'document',
  'custom',
];

type Dict = Record<string, unknown>;

function fail(): never {
  throw new NoxaraError('noxara-damaged');
}

function dict(value: unknown): Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Dict) : fail();
}

function list(value: unknown, max: number): unknown[] {
  return Array.isArray(value) && value.length <= max ? value : fail();
}

function num(value: unknown, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fail();
}

function str(value: unknown, max: number): string {
  return typeof value === 'string' && value.length <= max ? value : fail();
}

function bool(value: unknown): boolean {
  return typeof value === 'boolean' ? value : fail();
}

function id(value: unknown): string {
  return typeof value === 'string' && SAFE_ID.test(value) ? value : fail();
}

function color(value: unknown): string {
  return typeof value === 'string' && COLOR.test(value) ? value : fail();
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): T {
  return options.includes(value as T) ? (value as T) : fail();
}

/** Caja de fondo de un texto (esquema 12). */
function textBox(value: unknown): TextBoxStyle {
  const raw = dict(value);
  return { color: color(raw.color), padding: num(raw.padding, 0, MAX_BOX_EM), radius: num(raw.radius, 0, MAX_BOX_EM) };
}

/** Palabras resaltadas (esquema 12): números enteros, sin repetir, en orden. */
function textHighlight(value: unknown): TextHighlight {
  const raw = dict(value);
  const words = list(raw.words, MAX_HIGHLIGHT_WORDS).map((entry) => {
    const index = num(entry, 0, 100_000);
    return Number.isInteger(index) ? index : fail();
  });
  return { color: color(raw.color), words: [...new Set(words)].sort((a, b) => a - b) };
}

function assetSource(value: unknown): string {
  const src = str(value, 80);
  const assetId = assetIdFromRef(src);
  return assetId && SAFE_ID.test(assetId) ? src : fail();
}

function shadow(value: unknown): Shadow | null {
  if (value === null) return null;
  const raw = dict(value);
  return {
    color: color(raw.color),
    blur: num(raw.blur, 0, 10000),
    offsetX: num(raw.offsetX, -MAX_COORD, MAX_COORD),
    offsetY: num(raw.offsetY, -MAX_COORD, MAX_COORD),
  };
}

function gradient(value: unknown): GradientPaint | null {
  if (value === null) return null;
  const raw = dict(value);
  return { angle: num(raw.angle, -360, 360), from: color(raw.from), to: color(raw.to), ...(raw.radial === true ? { radial: true } : {}) };
}

function optionalColor(value: unknown): string | null {
  return value === null ? null : color(value);
}

function part(value: unknown): VectorPart {
  const raw = dict(value);
  const d = str(raw.d, MAX_PATH);
  if (!PATH_DATA.test(d)) fail();
  const transform = raw.transform === null ? null : list(raw.transform, 6).map((entry) => num(entry, -MAX_VIEW, MAX_VIEW));
  if (transform && transform.length !== 6) fail();
  return {
    d,
    fill: optionalColor(raw.fill),
    stroke: optionalColor(raw.stroke),
    strokeWidth: num(raw.strokeWidth, 0, 10000),
    opacity: num(raw.opacity, 0, 1),
    linecap: oneOf(raw.linecap, ['butt', 'round', 'square']),
    linejoin: oneOf(raw.linejoin, ['miter', 'round', 'bevel']),
    fillRule: oneOf(raw.fillRule, ['nonzero', 'evenodd']),
    transform,
  };
}

/** Milisegundos dentro de una página o de un archivo: el máximo es generoso, nunca negativo. */
const MAX_MEDIA_MS = 24 * 60 * 60 * 1000;

function motion(value: unknown): MotionEffect | null {
  if (value === null || value === undefined) return null;
  const raw = dict(value);
  return {
    type: oneOf(raw.type, MOTION_TYPES),
    direction: oneOf(raw.direction, MOTION_DIRECTIONS),
    duration: Math.round(num(raw.duration, MIN_EFFECT_MS, MAX_EFFECT_MS)),
    easing: oneOf(raw.easing, EASINGS),
  };
}

function emphasis(value: unknown): EmphasisEffect | null {
  if (value === null || value === undefined) return null;
  const raw = dict(value);
  return { type: oneOf(raw.type, EMPHASIS_TYPES), duration: Math.round(num(raw.duration, MIN_EFFECT_MS, MAX_EFFECT_MS)) };
}

function keyframe(value: unknown): Keyframe {
  const raw = dict(value);
  return {
    id: id(raw.id),
    time: num(raw.time, 0, MAX_PAGE_MS),
    dx: num(raw.dx, -MAX_COORD, MAX_COORD),
    dy: num(raw.dy, -MAX_COORD, MAX_COORD),
    scale: num(raw.scale, MIN_KEY_SCALE, MAX_KEY_SCALE),
    rotation: num(raw.rotation, -36000, 36000),
    opacity: num(raw.opacity, 0, 1),
    easing: oneOf(raw.easing, EASINGS),
  };
}

function animation(value: unknown): ObjectAnimation | null {
  if (value === null || value === undefined) return null;
  const raw = dict(value);
  const start = num(raw.start, 0, MAX_PAGE_MS);
  const end = raw.end === null ? null : num(raw.end, 0, MAX_PAGE_MS);
  if (end !== null && end <= start) fail();
  const keyframes = list(raw.keyframes, MAX_KEYFRAMES).map(keyframe);
  if (new Set(keyframes.map((frame) => frame.id)).size !== keyframes.length) fail();
  return {
    start,
    end,
    enter: motion(raw.enter),
    exit: motion(raw.exit),
    emphasis: emphasis(raw.emphasis),
    keyframes: [...keyframes].sort((a, b) => a.time - b.time),
  };
}

// ---- Edición de video por pistas (esquema 10) ----

function clipTransition(value: unknown): ClipTransition | null {
  if (value === null || value === undefined) return null;
  const raw = dict(value);
  return { type: oneOf(raw.type, CLIP_TRANSITIONS), duration: Math.round(num(raw.duration, MIN_TRANSITION_MS, MAX_TRANSITION_MS)) };
}

/** Efectos de video de un clip (esquema 14): tipo conocido, intensidad 0–100 y tramo dentro del clip. */
function clipEffects(value: unknown): ClipEffect[] | undefined {
  if (value === undefined) return undefined;
  return list(value, MAX_CLIP_EFFECTS).map((entry) => {
    const raw = dict(entry);
    return {
      type: oneOf(raw.type, CLIP_EFFECTS),
      intensity: num(raw.intensity, 0, 100),
      start: num(raw.start, 0, MAX_MEDIA_MS),
      duration: raw.duration === null ? null : num(raw.duration, MIN_TRANSITION_MS, MAX_MEDIA_MS),
    };
  });
}

/** Golpes de un clip de audio (esquema 14): milisegundos del archivo, dentro de él y en orden. */
function beats(value: unknown, sourceDuration: number): number[] | undefined {
  if (value === undefined) return undefined;
  const out = list(value, MAX_BEATS).map((entry) => num(entry, 0, sourceDuration));
  for (let index = 1; index < out.length; index += 1) if ((out[index] as number) < (out[index - 1] as number)) fail();
  return out;
}

function framing(value: unknown): ClipFraming | null {
  if (value === null || value === undefined) return null;
  const raw = dict(value);
  return { mode: oneOf(raw.mode, FRAMINGS), crop: parseCrop(raw.crop) };
}

function chromaKey(value: unknown): ChromaKey | null {
  if (value === null || value === undefined) return null;
  const raw = dict(value);
  return {
    color: color(raw.color),
    similarity: num(raw.similarity, 0, 100),
    smoothness: num(raw.smoothness, 0, 100),
    spill: num(raw.spill, 0, 100),
  };
}

function clipLook(value: unknown): ClipLook | null {
  if (value === null || value === undefined) return null;
  const raw = dict(value);
  return { adjust: parseAdjustments(raw.adjust), filter: parseFilter(raw.filter), chroma: chromaKey(raw.chroma) };
}

function speed(value: unknown): number | undefined {
  return value === undefined ? undefined : num(value, MIN_SPEED, MAX_SPEED);
}

function track(value: unknown): Track {
  const raw = dict(value);
  return {
    id: id(raw.id),
    kind: oneOf(raw.kind, TRACK_KINDS),
    name: str(raw.name, MAX_NAME),
    ...(raw.subtitles === undefined || raw.subtitles === false ? {} : { subtitles: bool(raw.subtitles) }),
  };
}

function audioTrack(value: unknown): AudioTrack {
  const raw = dict(value);
  return { id: id(raw.id), name: str(raw.name, MAX_NAME), muted: bool(raw.muted), locked: bool(raw.locked) };
}

function base(raw: Dict): BaseObject {
  const animated = animation(raw.animation);
  const transition = clipTransition(raw.transition);
  const effects = clipEffects(raw.effects);
  return {
    id: id(raw.id),
    name: str(raw.name, MAX_NAME),
    x: num(raw.x, -MAX_COORD, MAX_COORD),
    y: num(raw.y, -MAX_COORD, MAX_COORD),
    width: num(raw.width, 0, MAX_COORD),
    height: num(raw.height, 0, MAX_COORD),
    rotation: num(raw.rotation, -36000, 36000),
    opacity: num(raw.opacity, 0, 1),
    locked: bool(raw.locked),
    visible: bool(raw.visible),
    shadow: shadow(raw.shadow),
    ...(animated ? { animation: animated } : {}),
    // Una pista que no existe no rompe nada: el clip va en una pista propia (core/video/tracks.ts).
    ...(raw.track === undefined ? {} : { track: id(raw.track) }),
    ...(transition ? { transition } : {}),
    ...(effects && effects.length > 0 ? { effects } : {}),
  };
}

function audioClip(value: unknown): AudioClip {
  const raw = dict(value);
  const sourceDuration = num(raw.sourceDuration, 1, MAX_MEDIA_MS);
  const trimStart = num(raw.trimStart, 0, sourceDuration);
  const rate = speed(raw.speed);
  return {
    id: id(raw.id),
    name: str(raw.name, MAX_NAME),
    src: assetSource(raw.src),
    start: num(raw.start, 0, MAX_MEDIA_MS),
    trimStart,
    // Con otra velocidad suena `length × speed` del archivo.
    length: num(raw.length, 1, (sourceDuration - trimStart) / (rate ?? 1) + 1),
    sourceDuration,
    volume: num(raw.volume, 0, 1),
    fadeIn: num(raw.fadeIn, 0, MAX_MEDIA_MS),
    fadeOut: num(raw.fadeOut, 0, MAX_MEDIA_MS),
    ...(raw.track === undefined ? {} : { track: id(raw.track) }),
    ...(rate === undefined ? {} : { speed: rate }),
    ...(raw.reverse === undefined ? {} : { reverse: bool(raw.reverse) }),
    ...(raw.muted === undefined ? {} : { muted: bool(raw.muted) }),
    ...keepPitch(raw.keepPitch),
    ...(raw.beats === undefined ? {} : { beats: beats(raw.beats, sourceDuration) as number[] }),
    ...(raw.duck === undefined || raw.duck === false ? {} : { duck: bool(raw.duck) }),
  };
}

/** `keepPitch` solo se guarda cuando está desactivado (sin el campo, se conserva el tono). */
function keepPitch(value: unknown): { keepPitch?: false } {
  return value === undefined || bool(value) ? {} : { keepPitch: false };
}

function shape(raw: Dict): ShapeStyle {
  return {
    fill: color(raw.fill),
    stroke: raw.stroke === null ? null : color(raw.stroke),
    strokeWidth: num(raw.strokeWidth, 0, 10000),
    gradient: gradient(raw.gradient),
  };
}

function object(value: unknown, depth = 0): DocumentObject {
  const raw = dict(value);
  switch (raw.type) {
    case 'group':
      // El límite de profundidad evita desbordar la pila con un archivo malicioso.
      if (depth >= MAX_GROUP_DEPTH) fail();
      return {
        ...base(raw),
        type: 'group',
        children: list(raw.children, MAX_OBJECTS_PER_PAGE).map((child) => object(child, depth + 1)),
      };
    case 'rect':
      return {
        ...base(raw),
        ...shape(raw),
        type: 'rect',
        cornerRadius: num(raw.cornerRadius, 0, MAX_COORD),
      };
    case 'ellipse':
      return { ...base(raw), ...shape(raw), type: 'ellipse' };
    case 'polygon':
      return { ...base(raw), ...shape(raw), type: 'polygon', sides: num(raw.sides, MIN_SIDES, MAX_SIDES) };
    case 'star':
      return {
        ...base(raw),
        ...shape(raw),
        type: 'star',
        points: num(raw.points, MIN_POINTS, MAX_POINTS),
        innerRatio: num(raw.innerRatio, MIN_INNER_RATIO, MAX_INNER_RATIO),
      };
    case 'line':
      return {
        ...base(raw),
        type: 'line',
        stroke: color(raw.stroke),
        strokeWidth: num(raw.strokeWidth, 0, 10000),
        dash: oneOf(raw.dash, ['solid', 'dashed', 'dotted']),
        startCap: oneOf(raw.startCap, LINE_CAPS),
        endCap: oneOf(raw.endCap, LINE_CAPS),
      };
    case 'vector':
      return {
        ...base(raw),
        type: 'vector',
        viewWidth: num(raw.viewWidth, 0.001, MAX_VIEW),
        viewHeight: num(raw.viewHeight, 0.001, MAX_VIEW),
        parts: list(raw.parts, MAX_PARTS).map(part),
      };
    case 'frame':
      return {
        ...base(raw),
        type: 'frame',
        shape: oneOf(raw.shape, FRAME_SHAPES),
        src: raw.src === null ? null : assetSource(raw.src),
        fit: oneOf(raw.fit, ['cover', 'contain']),
        fill: color(raw.fill),
        stroke: optionalColor(raw.stroke),
        strokeWidth: num(raw.strokeWidth, 0, 10000),
        edit: raw.src === null ? null : parsePhotoEdit(raw.edit),
      };
    case 'text': {
      const family = str(raw.fontFamily, 80);
      return {
        ...base(raw),
        type: 'text',
        text: str(raw.text, MAX_TEXT),
        fontFamily: FONT_FAMILY.test(family) ? family : fail(),
        fontSize: num(raw.fontSize, 1, 10000),
        fontWeight: num(raw.fontWeight, 100, 900),
        italic: bool(raw.italic),
        underline: bool(raw.underline),
        color: color(raw.color),
        align: oneOf(raw.align, ['left', 'center', 'right']),
        lineHeight: num(raw.lineHeight, 0.1, 10),
        letterSpacing: num(raw.letterSpacing, -1000, 1000),
        stroke: optionalColor(raw.stroke),
        strokeWidth: num(raw.strokeWidth, 0, 10000),
        gradient: gradient(raw.gradient),
        curve: num(raw.curve, -100, 100),
        ...(raw.pageNumber === undefined || raw.pageNumber === null ? {} : { pageNumber: oneOf(raw.pageNumber, PAGE_NUMBER_FORMATS) }),
        ...(raw.box === undefined || raw.box === null ? {} : { box: textBox(raw.box) }),
        ...(raw.highlight === undefined || raw.highlight === null ? {} : { highlight: textHighlight(raw.highlight) }),
        ...(raw.fitHeight === undefined || raw.fitHeight === null ? {} : { fitHeight: num(raw.fitHeight, 1, MAX_COORD) }),
      };
    }
    case 'image': {
      const framed = framing(raw.framing);
      return {
        ...base(raw),
        type: 'image',
        src: assetSource(raw.src),
        fit: oneOf(raw.fit, ['cover', 'contain']),
        edit: parsePhotoEdit(raw.edit),
        ...(framed ? { framing: framed } : {}),
      };
    }
    case 'video': {
      const sourceDuration = num(raw.sourceDuration, 1, MAX_MEDIA_MS);
      const trimStart = num(raw.trimStart, 0, sourceDuration);
      const trimEnd = num(raw.trimEnd, 0, sourceDuration);
      if (trimEnd <= trimStart) fail();
      const rate = speed(raw.speed);
      const framed = framing(raw.framing);
      const look = clipLook(raw.look);
      return {
        ...base(raw),
        type: 'video',
        src: assetSource(raw.src),
        fit: oneOf(raw.fit, ['cover', 'contain']),
        trimStart,
        trimEnd,
        sourceDuration,
        muted: bool(raw.muted),
        volume: num(raw.volume, 0, 1),
        loop: bool(raw.loop),
        ...(rate === undefined ? {} : { speed: rate }),
        ...(raw.reverse === undefined ? {} : { reverse: bool(raw.reverse) }),
        ...keepPitch(raw.keepPitch),
        ...(raw.freezeAt === undefined || raw.freezeAt === null ? {} : { freezeAt: num(raw.freezeAt, 0, sourceDuration) }),
        ...(framed ? { framing: framed } : {}),
        ...(look ? { look } : {}),
      };
    }
    default:
      return fail();
  }
}

function background(value: unknown): PageBackground {
  const raw = dict(value);
  if (raw.type === 'solid') return { type: 'solid', color: color(raw.color) };
  if (raw.type === 'linear') {
    return { type: 'linear', angle: num(raw.angle, -360, 360), from: color(raw.from), to: color(raw.to), ...(raw.radial === true ? { radial: true } : {}) };
  }
  if (raw.type === 'pattern') {
    const pattern = str(raw.pattern, 40);
    if (!isPatternId(pattern)) fail();
    return { type: 'pattern', pattern, color: color(raw.color), base: color(raw.base), scale: num(raw.scale, 0.1, MAX_TILE_SCALE) };
  }
  if (raw.type === 'texture') {
    const texture = str(raw.texture, 40);
    if (!isTextureId(texture)) fail();
    return { type: 'texture', texture, color: color(raw.color), base: color(raw.base), scale: num(raw.scale, 0.1, MAX_TILE_SCALE) };
  }
  if (raw.type === 'image') {
    return {
      type: 'image',
      src: assetSource(raw.src),
      fit: oneOf(raw.fit, ['cover', 'contain', 'tile']),
      scale: num(raw.scale, 0.01, MAX_TILE_SCALE),
      edit: parsePhotoEdit(raw.edit),
    };
  }
  return fail();
}

function guide(value: unknown): Guide {
  const raw = dict(value);
  return {
    id: id(raw.id),
    axis: oneOf(raw.axis, ['x', 'y']),
    position: num(raw.position, -MAX_COORD, MAX_COORD),
  };
}

function page(value: unknown): Page {
  const raw = dict(value);
  const transition = dict(raw.transition);
  return {
    id: id(raw.id),
    name: str(raw.name, MAX_NAME),
    background: background(raw.background),
    objects: list(raw.objects, MAX_OBJECTS_PER_PAGE).map((entry) => object(entry)),
    guides: list(raw.guides, MAX_GUIDES_PER_PAGE).map(guide),
    transition: {
      type: oneOf(transition.type, TRANSITION_TYPES),
      duration: Math.round(num(transition.duration, MIN_TRANSITION_MS, MAX_TRANSITION_MS)),
    },
    notes: str(raw.notes, MAX_NOTES),
    // Opcional en el esquema 8: sin ella la página dura 5 s.
    ...(raw.duration === undefined ? {} : { duration: Math.round(num(raw.duration, MIN_PAGE_MS, MAX_PAGE_MS)) }),
    // Esquema 10: pistas de la línea de tiempo.
    ...(raw.tracks === undefined ? {} : { tracks: list(raw.tracks, MAX_TRACKS).map(track) }),
  };
}

function uniqueIds(doc: NoxaraDocument): void {
  const pageIds = new Set(doc.pages.map((item) => item.id));
  if (pageIds.size !== doc.pages.length) fail();
  for (const item of doc.pages) {
    const objectIds = new Set<string>();
    let total = 0;
    walkObjects(item.objects, (entry) => {
      objectIds.add(entry.id);
      total += 1;
    });
    if (objectIds.size !== total || total > MAX_OBJECTS_PER_PAGE) fail();
    if (new Set(item.guides.map((entry) => entry.id)).size !== item.guides.length) fail();
    const tracks = item.tracks ?? [];
    if (new Set(tracks.map((entry) => entry.id)).size !== tracks.length) fail();
  }
  const audioTracks = doc.audioTracks ?? [];
  if (new Set(audioTracks.map((entry) => entry.id)).size !== audioTracks.length) fail();
}

type Migration = (raw: Dict) => Dict;

// Cada posición sube un documento de la versión i + 1 a la i + 2. No se editan las publicadas.
const MIGRATIONS: readonly Migration[] = [
  // De 1 a 2: las páginas estrenan guías; los grupos no requieren cambios.
  (raw) => ({
    ...raw,
    schemaVersion: 2,
    pages: Array.isArray(raw.pages)
      ? raw.pages.map((entry: unknown) => (entry && typeof entry === 'object' ? { guides: [], ...entry } : entry))
      : raw.pages,
  }),
  // De 2 a 3: efectos en todos los objetos. Lo existente queda igual: sin sombra ni degradado.
  (raw) => ({
    ...raw,
    schemaVersion: 3,
    pages: Array.isArray(raw.pages)
      ? raw.pages.map((entry: unknown) =>
          entry && typeof entry === 'object' && Array.isArray((entry as Dict).objects)
            ? { ...entry, objects: ((entry as Dict).objects as unknown[]).map(upgradeObjectToV3) }
            : entry,
        )
      : raw.pages,
  }),
  // De 3 a 4: edición fotográfica. Las imágenes, los marcos y los fondos de imagen empiezan sin editar.
  (raw) => ({
    ...raw,
    schemaVersion: 4,
    pages: Array.isArray(raw.pages) ? raw.pages.map(upgradePageToV4) : raw.pages,
  }),
  // De 4 a 5: eliminación de objetos. Las fotos editadas empiezan sin nada eliminado.
  (raw) => ({
    ...raw,
    schemaVersion: 5,
    pages: Array.isArray(raw.pages) ? raw.pages.map(upgradePageToV5) : raw.pages,
  }),
  // De 5 a 6: el parche de lo eliminado dice su formato. Los guardados son del formato 1
  // (conservan la transparencia del original): se siguen viendo exactamente igual.
  (raw) => ({
    ...raw,
    schemaVersion: 6,
    pages: Array.isArray(raw.pages) ? raw.pages.map(upgradePageToV6) : raw.pages,
  }),
  // De 6 a 7: presentaciones. Cada página entra sin transición y sin notas; ningún texto se
  // numera solo. Lo guardado se ve exactamente igual.
  (raw) => ({
    ...raw,
    schemaVersion: 7,
    pages: Array.isArray(raw.pages)
      ? raw.pages.map((entry: unknown) =>
          entry && typeof entry === 'object' && !Array.isArray(entry) ? { transition: defaultTransition(), notes: '', ...entry } : entry,
        )
      : raw.pages,
  }),
  // De 7 a 8: animación y vídeo. Cada página dura 5 s y el diseño no tiene audio; ningún
  // objeto se anima. Lo guardado se ve exactamente igual.
  (raw) => ({
    ...raw,
    schemaVersion: 8,
    audio: Array.isArray(raw.audio) ? raw.audio : [],
    pages: Array.isArray(raw.pages)
      ? raw.pages.map((entry: unknown) =>
          entry && typeof entry === 'object' && !Array.isArray(entry) ? { duration: DEFAULT_PAGE_MS, ...entry } : entry,
        )
      : raw.pages,
  }),
  // De 8 a 9: Borrador de imagen. Las fotos editadas empiezan sin nada borrado: se ven igual.
  (raw) => ({
    ...raw,
    schemaVersion: 9,
    pages: Array.isArray(raw.pages) ? raw.pages.map(upgradePageToV9) : raw.pages,
  }),
  // De 9 a 10: edición de video por pistas. Cada objeto de primer nivel recibe su pista (una por
  // objeto, como las filas de la línea de tiempo de la Etapa 9, de abajo hacia arriba) y cada pista
  // de audio del diseño, su pista de audio. Nada cambia de tiempo ni de orden: se ve igual.
  (raw) => upgradeDocToV10(raw),
  // De 10 a 11 (mejora, bloque 4): solo estrenan los tipos de diseño `video` y `post`. Lo
  // guardado conserva su tipo y se ve igual.
  (raw) => ({ ...raw, schemaVersion: 11 }),
  // De 11 a 12 (mejora, bloque 5): los textos estrenan caja de fondo y palabras resaltadas, ambas
  // opcionales. Lo guardado no las lleva y se ve igual.
  (raw) => ({ ...raw, schemaVersion: 12 }),
  // De 12 a 13 (mejora, bloque 6): los clips con otra velocidad pasan a conservar el tono (lo que
  // se pidió); quien prefiera el efecto de antes desactiva «Conservar el tono» en el clip.
  (raw) => ({ ...raw, schemaVersion: 13 }),
  // De 13 a 14 (mejora, bloque 7): efectos por clip, transiciones nuevas, golpes y ducking, todo
  // opcional. Lo guardado no los lleva y se ve y suena igual.
  (raw) => ({ ...raw, schemaVersion: 14 }),
];

const TRACK_KIND_OF: Record<string, Track['kind']> = { video: 'video', image: 'image', text: 'text' };

function upgradeDocToV10(raw: Dict): Dict {
  const audio = Array.isArray(raw.audio) ? raw.audio : [];
  const audioTracks: AudioTrack[] = [];
  const clips = audio.map((entry: unknown) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
    const clip = entry as Dict;
    if (typeof clip.track === 'string' || typeof clip.id !== 'string') return clip;
    const trackId = `a-${clip.id}`.slice(0, 64);
    audioTracks.push({ id: trackId, name: '', muted: false, locked: false });
    return { ...clip, track: trackId };
  });
  return {
    ...raw,
    schemaVersion: 10,
    audio: clips,
    audioTracks: Array.isArray(raw.audioTracks) ? raw.audioTracks : audioTracks,
    pages: Array.isArray(raw.pages) ? raw.pages.map(upgradePageToV10) : raw.pages,
  };
}

function upgradePageToV10(entry: unknown): unknown {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
  const page = entry as Dict;
  if (Array.isArray(page.tracks) || !Array.isArray(page.objects)) return page;
  const tracks: Track[] = [];
  const objects = page.objects.map((value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const object = value as Dict;
    if (typeof object.id !== 'string') return object;
    const trackId = `t-${object.id}`.slice(0, 64);
    tracks.push({ id: trackId, kind: TRACK_KIND_OF[String(object.type)] ?? 'elements', name: '' });
    return { ...object, track: trackId };
  });
  return { ...page, tracks, objects };
}

/** Una edición de foto del esquema 8 estrena `erase` (sin pisar lo que traiga). */
function upgradeEditToV9(edit: unknown): unknown {
  return edit && typeof edit === 'object' && !Array.isArray(edit) ? { erase: null, ...edit } : edit;
}

function upgradePageToV9(entry: unknown): unknown {
  if (!entry || typeof entry !== 'object') return entry;
  const page = entry as Dict;
  const background = page.background as Dict | undefined;
  return {
    ...page,
    background: background && background.type === 'image' ? { ...background, edit: upgradeEditToV9(background.edit) } : background,
    objects: Array.isArray(page.objects) ? page.objects.map(upgradeObjectToV9) : page.objects,
  };
}

function upgradeObjectToV9(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const raw = value as Dict;
  if (raw.type === 'image' || raw.type === 'frame') return { ...raw, edit: upgradeEditToV9(raw.edit) };
  if (raw.type === 'group' && Array.isArray(raw.children)) return { ...raw, children: raw.children.map(upgradeObjectToV9) };
  return raw;
}

/** Una edición de foto del esquema 5: su parche, si lo tiene, es del formato 1. */
function upgradeEditToV6(edit: unknown): unknown {
  if (!edit || typeof edit !== 'object' || Array.isArray(edit)) return edit;
  const retouch = (edit as Dict).retouch;
  if (!retouch || typeof retouch !== 'object' || Array.isArray(retouch)) return edit;
  return { ...edit, retouch: { format: 1, ...retouch } };
}

function upgradePageToV6(entry: unknown): unknown {
  if (!entry || typeof entry !== 'object') return entry;
  const page = entry as Dict;
  const background = page.background as Dict | undefined;
  return {
    ...page,
    background: background && background.type === 'image' ? { ...background, edit: upgradeEditToV6(background.edit) } : background,
    objects: Array.isArray(page.objects) ? page.objects.map(upgradeObjectToV6) : page.objects,
  };
}

function upgradeObjectToV6(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const raw = value as Dict;
  if (raw.type === 'image' || raw.type === 'frame') return { ...raw, edit: upgradeEditToV6(raw.edit) };
  if (raw.type === 'group' && Array.isArray(raw.children)) return { ...raw, children: raw.children.map(upgradeObjectToV6) };
  return raw;
}

/** Una edición de foto del esquema 4 estrena `retouch`. */
function upgradeEditToV5(edit: unknown): unknown {
  return edit && typeof edit === 'object' && !Array.isArray(edit) ? { retouch: null, ...edit } : edit;
}

function upgradePageToV5(entry: unknown): unknown {
  if (!entry || typeof entry !== 'object') return entry;
  const page = entry as Dict;
  const background = page.background as Dict | undefined;
  return {
    ...page,
    background: background && background.type === 'image' ? { ...background, edit: upgradeEditToV5(background.edit) } : background,
    objects: Array.isArray(page.objects) ? page.objects.map(upgradeObjectToV5) : page.objects,
  };
}

function upgradeObjectToV5(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const raw = value as Dict;
  if (raw.type === 'image' || raw.type === 'frame') return { ...raw, edit: upgradeEditToV5(raw.edit) };
  if (raw.type === 'group' && Array.isArray(raw.children)) return { ...raw, children: raw.children.map(upgradeObjectToV5) };
  return raw;
}

function upgradePageToV4(entry: unknown): unknown {
  if (!entry || typeof entry !== 'object') return entry;
  const page = entry as Dict;
  const background = page.background as Dict | undefined;
  return {
    ...page,
    background: background && background.type === 'image' ? { edit: null, ...background } : background,
    objects: Array.isArray(page.objects) ? page.objects.map(upgradeObjectToV4) : page.objects,
  };
}

/** Campos que estrenó la versión 4. */
function upgradeObjectToV4(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const raw = value as Dict;
  if (raw.type === 'image' || raw.type === 'frame') return { edit: null, ...raw };
  if (raw.type === 'group' && Array.isArray(raw.children)) return { ...raw, children: raw.children.map(upgradeObjectToV4) };
  return raw;
}

/** Campos que estrenó la versión 3. Lo que ya traiga el objeto no se pisa. */
function upgradeObjectToV3(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const raw = value as Dict;
  const withShadow = { shadow: null, ...raw };
  switch (raw.type) {
    case 'text':
      return { underline: false, stroke: null, strokeWidth: 0, gradient: null, curve: 0, ...withShadow };
    case 'rect':
    case 'ellipse':
      return { gradient: null, ...withShadow };
    case 'group':
      return { ...withShadow, children: Array.isArray(raw.children) ? raw.children.map(upgradeObjectToV3) : raw.children };
    default:
      return withShadow;
  }
}

/** Sube objetos sueltos, como los de un portapapeles copiado con una versión anterior. */
export function upgradeLooseObjects(objects: readonly DocumentObject[]): DocumentObject[] {
  return objects.map((object) => upgradeObjectToV9(upgradeObjectToV6(upgradeObjectToV5(upgradeObjectToV4(upgradeObjectToV3(object))))) as DocumentObject);
}

/** Sube un documento antiguo al esquema actual sin validar sus campos. */
function migrate(raw: Dict): Dict {
  const version = raw.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) fail();
  if (version > DOCUMENT_SCHEMA_VERSION) throw new NoxaraError('noxara-newer-version');
  let current = raw;
  for (let step = version; step < DOCUMENT_SCHEMA_VERSION; step += 1) {
    current = (MIGRATIONS[step - 1] as Migration)(current);
  }
  return current;
}

/**
 * Sube un documento guardado en esta misma base. Es de confianza, así que solo se
 * migra; `parseDocument`, más estricto, queda para lo que llega de fuera.
 */
export function upgradeStoredDocument(value: NoxaraDocument): NoxaraDocument {
  return value.schemaVersion === DOCUMENT_SCHEMA_VERSION
    ? value
    : (migrate(value as unknown as Dict) as unknown as NoxaraDocument);
}

export function parseDocument(value: unknown): NoxaraDocument {
  const original = dict(value).schemaVersion;
  const raw = migrate(dict(value));
  // Un archivo de antes del esquema 11 no puede traer los tipos que aún no existían.
  if (typeof original === 'number' && original < VIDEO_KINDS_SINCE && (raw.kind === 'video' || raw.kind === 'post')) fail();
  const doc: NoxaraDocument = {
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    id: id(raw.id),
    name: str(raw.name, MAX_NAME),
    kind: oneOf(raw.kind, KINDS),
    width: num(raw.width, 1, Number.MAX_SAFE_INTEGER),
    height: num(raw.height, 1, Number.MAX_SAFE_INTEGER),
    unit: oneOf<Unit>(raw.unit, UNITS),
    dpi: num(raw.dpi, 1, 2400),
    pages: list(raw.pages, MAX_PAGES).map(page),
    ...(raw.audio === undefined ? {} : { audio: list(raw.audio, MAX_AUDIO_CLIPS).map(audioClip) }),
    ...(raw.audioTracks === undefined ? {} : { audioTracks: list(raw.audioTracks, MAX_AUDIO_TRACKS).map(audioTrack) }),
    ...(raw.duckLevel === undefined ? {} : { duckLevel: num(raw.duckLevel, MIN_DUCK_LEVEL, 1) }),
    createdAt: num(raw.createdAt, 0, Number.MAX_SAFE_INTEGER),
    updatedAt: num(raw.updatedAt, 0, Number.MAX_SAFE_INTEGER),
  };
  if (doc.name.trim() === '') fail();
  if (doc.pages.length === 0) fail();
  if (!Number.isInteger(doc.width) || !Number.isInteger(doc.height)) fail();
  if (checkPixelSize(doc.width, doc.height)) fail();
  uniqueIds(doc);
  if (new Set((doc.audio ?? []).map((clip) => clip.id)).size !== (doc.audio ?? []).length) fail();
  // Un archivo de antes del esquema 12 no puede traer cajas ni palabras resaltadas.
  if (typeof original === 'number' && original < TEXT_STYLE_SINCE) {
    for (const entry of doc.pages) {
      walkObjects(entry.objects, (object) => {
        if (object.type === 'text' && (object.box || object.highlight)) fail();
      });
    }
  }
  // Ni clips con `keepPitch: false` antes del esquema 13 (el campo no existía).
  if (typeof original === 'number' && original < KEEP_PITCH_SINCE) {
    if ((doc.audio ?? []).some((clip) => 'keepPitch' in clip)) fail();
    for (const entry of doc.pages) {
      walkObjects(entry.objects, (object) => {
        if (object.type === 'video' && 'keepPitch' in object) fail();
      });
    }
  }
  // Ni efectos, transiciones nuevas, golpes o ducking antes del esquema 14.
  if (typeof original === 'number' && original < PRO_VIDEO_SINCE) {
    if (doc.duckLevel !== undefined || (doc.audio ?? []).some((clip) => clip.beats !== undefined || clip.duck !== undefined)) fail();
    for (const entry of doc.pages) {
      for (const object of entry.objects) {
        if (object.effects) fail();
        if (object.transition && !LEGACY_CLIP_TRANSITIONS.includes(object.transition.type)) fail();
      }
    }
  }
  return doc;
}
