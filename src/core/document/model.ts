// Modelo propio y versionado del documento. No depende de ningún motor de lienzo:
// editor-engine lo convierte a y desde Fabric.
import type { Adjustments, CropRect, PhotoEdit, PhotoFilter } from '../photo/types';
import type { Unit } from './units';

export type { PhotoEdit } from '../photo/types';

// v2: grupos (con hijos) y guías por página.
// v3: sombras, degradados, texto curvo y con contorno, polígonos, estrellas, líneas, vectores,
// marcos y fondos con patrón, textura o imagen.
// v4: edición fotográfica no destructiva (`edit`) en imágenes, marcos y fondos de imagen.
// v7: presentaciones: transición y notas por página, y numeración automática en textos.
// v8: animación y vídeo: animaciones y fotogramas clave por objeto, objetos de vídeo, duración
// de cada página y pistas de audio del diseño.
// v9: Borrador de imagen: capa de lo borrado (`edit.erase`) en imágenes, marcos y fondos.
// v10: edición de video por pistas: pistas de cada página y de audio, transición entre clips,
// velocidad, invertir y congelar, encuadre, ajustes y croma por clip, y audio con velocidad.
// v11 (mejora, bloque 4): dos tipos de diseño nuevos, `video` (videos vertical y horizontal) y
// `post` (publicación vertical 4:5). Nada más cambia: lo guardado se ve igual.
// v12 (mejora, bloque 5): los textos pueden llevar caja de fondo (`box`) y palabras resaltadas
// (`highlight`), para los estilos de subtítulo. Opcionales: lo guardado se ve igual.
// v13 (mejora, bloque 6): los clips de video y de audio pueden llevar `keepPitch: false` para que
// el tono cambie con la velocidad. Sin el campo el tono se conserva (también en lo ya guardado).
// v14 (mejora, bloque 7): efectos de video por clip (`effects`), más transiciones entre clips,
// golpes (`beats`) y «bajar con la voz» (`duck`) en los clips de audio, y el nivel del ducking
// del documento (`duckLevel`). Todo opcional: lo guardado se ve y suena igual.
export const DOCUMENT_SCHEMA_VERSION = 14;

/** Esquema desde el que existen los efectos por clip, las transiciones nuevas, los golpes y el ducking. */
export const PRO_VIDEO_SINCE = 14;

/** Esquema desde el que un clip puede llevar `keepPitch`. */
export const KEEP_PITCH_SINCE = 13;

/** Esquema desde el que existen los tipos `video` y `post`. */
export const VIDEO_KINDS_SINCE = 11;

/** Esquema desde el que un texto puede llevar caja de fondo y palabras resaltadas. */
export const TEXT_STYLE_SINCE = 12;

export type DesignKind =
  | 'square'
  | 'post'
  | 'story'
  | 'video'
  | 'thumbnail'
  | 'cover'
  | 'presentation'
  | 'poster'
  | 'document'
  | 'custom';

/** Sombra proyectada. Medidas en píxeles del documento. */
export interface Shadow {
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

/** Degradado lineal sobre la caja del objeto. */
export interface GradientPaint {
  /** Grados: 0 va de izquierda a derecha, 90 de arriba abajo. */
  angle: number;
  from: string;
  to: string;
  /** Versión 1.2.2: degradado circular desde el centro (el ángulo no cuenta). */
  radial?: boolean;
}

/** Propiedades comunes de todo objeto. Posición y tamaño en píxeles del documento. */
export interface BaseObject {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Grados en sentido horario, alrededor del centro del objeto. */
  rotation: number;
  /** De 0 a 1. */
  opacity: number;
  locked: boolean;
  visible: boolean;
  /** Los grupos la ignoran: se aplica a sus hijos. */
  shadow: Shadow | null;
  /**
   * Animación en la línea de tiempo de su página (esquema 8). Sin el campo (o `null`) el objeto
   * se ve quieto toda la página. Solo cuenta en los objetos de primer nivel: dentro de un grupo
   * se anima el grupo entero.
   */
  animation?: ObjectAnimation | null;
  /**
   * Pista de la línea de tiempo (esquema 10), solo en objetos de primer nivel. Sin el campo, o con
   * una pista que no existe, el objeto va en una pista propia (ver `core/video/tracks.ts`).
   */
  track?: string;
  /** Transición desde el clip anterior de la misma pista, si está pegado a él (esquema 10). */
  transition?: ClipTransition | null;
  /** Efectos de video del clip (esquema 14), en el orden en que se aplican. */
  effects?: ClipEffect[];
}

// ---- Edición de video por pistas (esquema 10) ----

/** Pistas de la página: de abajo hacia arriba, como los objetos. */
export const TRACK_KINDS = ['video', 'image', 'text', 'elements'] as const;
export type TrackKind = (typeof TRACK_KINDS)[number];

export interface Track {
  id: string;
  kind: TrackKind;
  /** Vacío: la interfaz le pone «Video 1», «Texto 2»… */
  name: string;
  /** Pista de subtítulos (una pista de texto con estilo de subtítulo). */
  subtitles?: boolean;
}

/** Pista de audio del diseño entero (sus clips son `AudioClip`). */
export interface AudioTrack {
  id: string;
  name: string;
  muted: boolean;
  locked: boolean;
}

export const CLIP_TRANSITIONS = [
  'fade',
  'dip',
  'slide',
  'push',
  'zoom',
  // Mejora, bloque 7 (esquema 14).
  'wipe-left',
  'wipe-right',
  'wipe-up',
  'wipe-down',
  'spin',
  'blur',
  'flash',
  'zoom-in',
  'bounce',
] as const;
export type ClipTransitionType = (typeof CLIP_TRANSITIONS)[number];
/** Las que existían antes del esquema 14. */
export const LEGACY_CLIP_TRANSITIONS: readonly ClipTransitionType[] = ['fade', 'dip', 'slide', 'push', 'zoom'];

/**
 * Efectos de video por clip (mejora, bloque 7). Los de movimiento (sacudida, zoom de impacto) los
 * aplica el evaluador como pose; los demás se pintan sobre los píxeles del clip
 * (`core/video/fx-pixels.ts`). Iguales en la vista previa, la presentación y lo exportado.
 */
export const CLIP_EFFECTS = ['shake', 'impact', 'flash', 'glitch', 'rgb', 'vhs', 'motion-blur', 'vignette', 'grain', 'bw', 'slowmo'] as const;
export type ClipEffectType = (typeof CLIP_EFFECTS)[number];
export const MAX_CLIP_EFFECTS = 12;

export interface ClipEffect {
  type: ClipEffectType;
  /** De 0 a 100. */
  intensity: number;
  /** Milisegundos desde el inicio del clip en que empieza. */
  start: number;
  /** Milisegundos que dura; `null` es hasta el final del clip. */
  duration: number | null;
}

/** Golpes de un clip de audio: como mucho, estos (ms del archivo). */
export const MAX_BEATS = 4000;
/** Nivel de la música mientras hay voz (fracción del volumen) si el documento no dice otro. */
export const DEFAULT_DUCK_LEVEL = 0.3;
export const MIN_DUCK_LEVEL = 0.05;

export interface ClipTransition {
  type: ClipTransitionType;
  /** Milisegundos (100–5000). */
  duration: number;
}

/**
 * Encuadre de un clip de imagen o video en la página: encajar (se ve entero), llenar (cubre la
 * página), recortar (se elige qué parte llena la página) y fondo desenfocado (encaja y rellena
 * los bordes con la misma imagen desenfocada). Con encuadre, la caja del objeto es la página.
 */
export const FRAMINGS = ['fit', 'fill', 'crop', 'blur'] as const;
export type FramingMode = (typeof FRAMINGS)[number];

export interface ClipFraming {
  mode: FramingMode;
  /** Parte del archivo que se usa, en fracciones (solo cuenta en «recortar»). */
  crop: CropRect;
}

/** Croma: lo que se parece a `color` se vuelve transparente. Valores de 0 a 100. */
export interface ChromaKey {
  color: string;
  similarity: number;
  smoothness: number;
  /** Quita el reflejo del color de fondo en los bordes. */
  spill: number;
}

/** Ajustes, filtro y croma de un clip de video, con los mismos números que la edición de fotos. */
export interface ClipLook {
  adjust: Adjustments;
  filter: PhotoFilter | null;
  chroma: ChromaKey | null;
}

export const MIN_SPEED = 0.25;
export const MAX_SPEED = 4;
export const SPEED_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const;
export const MAX_TRACKS = 5000;
export const MAX_AUDIO_TRACKS = 50;

// ---- Animación (esquema 8) ----

/** Curvas de velocidad. */
export const EASINGS = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'back', 'bounce'] as const;
export type Easing = (typeof EASINGS)[number];

/** Efectos de entrada y de salida (la salida es la entrada al revés). */
export const MOTION_TYPES = ['appear', 'fade', 'slide', 'zoom', 'pop', 'spin', 'drop'] as const;
export type MotionType = (typeof MOTION_TYPES)[number];

/** De qué lado llega (o hacia cuál se va) un objeto que se desliza. */
export const MOTION_DIRECTIONS = ['left', 'right', 'up', 'down'] as const;
export type MotionDirection = (typeof MOTION_DIRECTIONS)[number];

export interface MotionEffect {
  type: MotionType;
  direction: MotionDirection;
  /** Milisegundos. */
  duration: number;
  easing: Easing;
}

/** Énfasis: se repite mientras el objeto está en escena, entre la entrada y la salida. */
export const EMPHASIS_TYPES = ['pulse', 'wiggle', 'flash', 'float', 'turn'] as const;
export type EmphasisType = (typeof EMPHASIS_TYPES)[number];

export interface EmphasisEffect {
  type: EmphasisType;
  /** Milisegundos de cada repetición. */
  duration: number;
}

/**
 * Fotograma clave: desplazamiento sobre la posición del objeto en el diseño, en un momento de
 * la página. Mover el objeto mueve todo su recorrido.
 */
export interface Keyframe {
  id: string;
  /** Milisegundos desde el inicio de la página. */
  time: number;
  /** Píxeles del documento. */
  dx: number;
  dy: number;
  /** Multiplica el tamaño: 1 es el tamaño del diseño. */
  scale: number;
  /** Grados que se suman al giro del diseño. */
  rotation: number;
  /** Multiplica la opacidad del diseño, de 0 a 1. */
  opacity: number;
  /** Curva del tramo que llega a este fotograma. */
  easing: Easing;
}

export interface ObjectAnimation {
  /** Milisegundos desde el inicio de la página en que aparece (retardo). */
  start: number;
  /** Milisegundos en que termina de irse; `null` es hasta el final de la página. */
  end: number | null;
  enter: MotionEffect | null;
  exit: MotionEffect | null;
  emphasis: EmphasisEffect | null;
  keyframes: Keyframe[];
}

export const MIN_EFFECT_MS = 100;
export const MAX_EFFECT_MS = 20000;
export const MIN_PAGE_MS = 500;
/** Diez minutos por página (esquema 10; antes, 2 minutos). */
export const MAX_PAGE_MS = 600000;
export const DEFAULT_PAGE_MS = 5000;
export const MAX_KEYFRAMES = 100;
export const MIN_KEY_SCALE = 0.01;
export const MAX_KEY_SCALE = 20;
/** Clips de audio del diseño (esquema 10; antes, 20). */
export const MAX_AUDIO_CLIPS = 200;

export interface ShapeStyle {
  fill: string;
  stroke: string | null;
  strokeWidth: number;
  /** Si existe, sustituye a `fill`. `fill` se conserva para volver al color sólido. */
  gradient: GradientPaint | null;
}

export interface RectObject extends BaseObject, ShapeStyle {
  type: 'rect';
  cornerRadius: number;
}

export interface EllipseObject extends BaseObject, ShapeStyle {
  type: 'ellipse';
}

/** Polígono regular ajustado a su caja. */
export interface PolygonObject extends BaseObject, ShapeStyle {
  type: 'polygon';
  sides: number;
}

export interface StarObject extends BaseObject, ShapeStyle {
  type: 'star';
  points: number;
  /** Radio interior respecto al exterior, de 0.1 a 0.95. */
  innerRatio: number;
}

export type LineCap = 'none' | 'arrow' | 'triangle' | 'circle';
export type LineDash = 'solid' | 'dashed' | 'dotted';

/** Línea horizontal centrada en su caja; se orienta girándola. */
export interface LineObject extends BaseObject {
  type: 'line';
  stroke: string;
  strokeWidth: number;
  dash: LineDash;
  startCap: LineCap;
  endCap: LineCap;
}

/** Una pieza de dibujo vectorial: siempre pasa por la validación de `d`, nunca es marcado. */
export interface VectorPart {
  d: string;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  opacity: number;
  linecap: 'butt' | 'round' | 'square';
  linejoin: 'miter' | 'round' | 'bevel';
  fillRule: 'nonzero' | 'evenodd';
  /** Matriz [a, b, c, d, e, f] del SVG original, o `null`. */
  transform: number[] | null;
}

/** Icono, ilustración, sticker, figura o SVG importado: varias piezas dentro de una caja. */
export interface VectorObject extends BaseObject {
  type: 'vector';
  viewWidth: number;
  viewHeight: number;
  parts: VectorPart[];
}

export const FRAME_SHAPES = [
  'circle',
  'rounded',
  // Versión 1.2.2: un cuadrado o rectángulo con esquinas rectas (al soltar una foto en un rectángulo).
  'square',
  'squircle',
  'arch',
  'hexagon',
  'diamond',
  'heart',
  'star',
  'blob',
  'ticket',
] as const;
export type FrameShape = (typeof FRAME_SHAPES)[number];

/** Imagen recortada a una forma. Sin imagen se ve el relleno. */
export interface FrameObject extends BaseObject {
  type: 'frame';
  shape: FrameShape;
  src: string | null;
  fit: 'cover' | 'contain';
  fill: string;
  stroke: string | null;
  strokeWidth: number;
  /** Edición de la foto del marco. Sin ella (o `null`) se ve el original. */
  edit?: PhotoEdit | null;
}

export type TextAlign = 'left' | 'center' | 'right';

export interface TextObject extends BaseObject {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  underline: boolean;
  color: string;
  align: TextAlign;
  /** Multiplicador del tamaño de letra. */
  lineHeight: number;
  /** Píxeles entre letras. */
  letterSpacing: number;
  stroke: string | null;
  strokeWidth: number;
  gradient: GradientPaint | null;
  /** De -100 a 100. 0 es recto; positivo, arco hacia arriba; negativo, hacia abajo. */
  curve: number;
  /**
   * Numeración automática (esquema 7): el texto lo escribe la app con el número de su página
   * cada vez que cambian las páginas. Sin el campo (o `null`) es un texto normal.
   */
  pageNumber?: PageNumberFormat | null;
  /** Caja de color detrás de cada línea (esquema 12). Sin el campo (o `null`), ninguna. */
  box?: TextBoxStyle | null;
  /** Palabras con otro color (esquema 12). Sin el campo (o `null`), ninguna. */
  highlight?: TextHighlight | null;
  /**
   * Versión 1.2.2: «Ajustar la letra a la caja». La letra se agranda o achica sola para llenar este
   * alto (píxeles) al escribir o cambiar el ancho. Sin el campo (o `null`), el tamaño es fijo.
   */
  fitHeight?: number | null;
}

/**
 * Caja de fondo de un texto: un rectángulo redondeado detrás de cada línea. Las medidas van en
 * fracciones del tamaño de letra, así crecen con el texto al escalarlo.
 */
export interface TextBoxStyle {
  color: string;
  /** Margen alrededor de la línea, de 0 a 2 (× tamaño de letra). */
  padding: number;
  /** Radio de las esquinas, de 0 a 2 (× tamaño de letra). */
  radius: number;
}

/** Palabras resaltadas: su número de orden (desde 0) separando por espacios y saltos de línea. */
export interface TextHighlight {
  color: string;
  words: number[];
}

export const MAX_HIGHLIGHT_WORDS = 500;
export const MAX_BOX_EM = 2;

export const PAGE_NUMBER_FORMATS = ['number', 'of-total'] as const;
/** `number`: «3»; `of-total`: «3 / 12». */
export type PageNumberFormat = (typeof PAGE_NUMBER_FORMATS)[number];

export interface ImageObject extends BaseObject {
  type: 'image';
  /** Referencia al almacén de recursos: `asset:<id>`. */
  src: string;
  fit: 'cover' | 'contain';
  /** Recorte, giro, ajustes, filtro y máscara. El archivo original no se toca nunca. */
  edit?: PhotoEdit | null;
  /** Encuadre en la página como clip de video (esquema 10). */
  framing?: ClipFraming | null;
}

/**
 * Vídeo importado (esquema 8). Se reproduce en la línea de tiempo de su página desde que el
 * objeto aparece (`animation.start`, o 0), recortado entre `trimStart` y `trimEnd`.
 */
export interface VideoObject extends BaseObject {
  type: 'video';
  /** Referencia al almacén de recursos: `asset:<id>`. */
  src: string;
  fit: 'cover' | 'contain';
  /** Milisegundos del archivo donde empieza y termina lo que se ve. */
  trimStart: number;
  trimEnd: number;
  /** Duración del archivo en milisegundos (para limitar el recorte). */
  sourceDuration: number;
  muted: boolean;
  /** De 0 a 1. */
  volume: number;
  /** Al terminar el recorte vuelve a empezar; si no, se queda en el último fotograma. */
  loop: boolean;
  /** Esquema 10. Velocidad de 0.25 a 4; sin el campo, 1. */
  speed?: number;
  /** Se ve de atrás hacia adelante (del final del recorte al inicio). */
  reverse?: boolean;
  /** Esquema 13. Con otra velocidad, el sonido conserva su tono; sin el campo, sí. `false` lo cambia con la velocidad. */
  keepPitch?: boolean;
  /** Fotograma congelado: milisegundos del archivo que se ven todo el clip (sin sonido). */
  freezeAt?: number | null;
  framing?: ClipFraming | null;
  look?: ClipLook | null;
}

/**
 * Grupo. `x`, `y`, `width`, `height` y `rotation` son su caja en la página.
 * Las coordenadas de los hijos son locales: (0, 0) es la esquina superior izquierda
 * de la caja sin girar, así que mover o girar el grupo no toca a los hijos.
 */
export interface GroupObject extends BaseObject {
  type: 'group';
  children: DocumentObject[];
}

export type DocumentObject =
  | RectObject
  | EllipseObject
  | PolygonObject
  | StarObject
  | LineObject
  | VectorObject
  | FrameObject
  | TextObject
  | ImageObject
  | VideoObject
  | GroupObject;

export type PageBackground =
  | { type: 'solid'; color: string }
  | { type: 'linear'; angle: number; from: string; to: string; radial?: boolean }
  /** `scale` multiplica el tamaño de la baldosa. */
  | { type: 'pattern'; pattern: string; color: string; base: string; scale: number }
  | { type: 'texture'; texture: string; color: string; base: string; scale: number }
  /** En `tile`, `scale` es el ancho de la baldosa como fracción del ancho de la página. */
  | { type: 'image'; src: string; fit: 'cover' | 'contain' | 'tile'; scale: number; edit?: PhotoEdit | null };

/** Guía del lienzo. `axis: 'x'` es una línea vertical en esa x; `axis: 'y'`, horizontal. */
export interface Guide {
  id: string;
  axis: 'x' | 'y';
  position: number;
}

export const TRANSITION_TYPES = ['none', 'fade', 'slide', 'push', 'zoom', 'wipe'] as const;
export type TransitionType = (typeof TRANSITION_TYPES)[number];

/** Cómo entra la página en el modo presentación. */
export interface PageTransition {
  type: TransitionType;
  /** Milisegundos. */
  duration: number;
}

export const MIN_TRANSITION_MS = 100;
export const MAX_TRANSITION_MS = 5000;
export const MAX_NOTES = 20000;

export function defaultTransition(): PageTransition {
  return { type: 'none', duration: 600 };
}

export interface Page {
  id: string;
  name: string;
  background: PageBackground;
  /** Orden de abajo hacia arriba. */
  objects: DocumentObject[];
  /** Ayudas de composición: nunca forman parte del diseño ni de sus miniaturas. */
  guides: Guide[];
  /** Transición al llegar a esta página en el modo presentación (esquema 7). */
  transition: PageTransition;
  /** Notas del presentador: no se dibujan ni se exportan como imagen; viajan en el .noxara. */
  notes: string;
  /** Milisegundos que dura la página en vídeo y GIF (esquema 8). Sin el campo, 5 s. */
  duration?: number;
  /** Pistas de la línea de tiempo (esquema 10), de abajo hacia arriba. */
  tracks?: Track[];
}

/** Pista de audio del diseño (esquema 8). Sus tiempos van sobre el diseño entero, página tras página. */
export interface AudioClip {
  id: string;
  name: string;
  /** Referencia al almacén de recursos: `asset:<id>`. */
  src: string;
  /** Milisegundos desde el inicio del diseño en que empieza a sonar. */
  start: number;
  /** Milisegundos del archivo donde empieza lo que suena. */
  trimStart: number;
  /** Milisegundos que suena. */
  length: number;
  /** Duración del archivo en milisegundos. */
  sourceDuration: number;
  /** De 0 a 1. */
  volume: number;
  /** Milisegundos de fundido al empezar y al terminar. */
  fadeIn: number;
  fadeOut: number;
  /** Esquema 10: pista de audio, velocidad, al revés y silencio. */
  track?: string;
  speed?: number;
  reverse?: boolean;
  muted?: boolean;
  /** Esquema 13. Con otra velocidad, conserva el tono; sin el campo, sí. `false` lo cambia con la velocidad. */
  keepPitch?: boolean;
  /** Esquema 14. Golpes del sonido en milisegundos del archivo, ordenados (música propia o detectados). */
  beats?: number[];
  /** Esquema 14. Es música: baja sola mientras suena la voz (ducking). */
  duck?: boolean;
}

export function pageDuration(page: Pick<Page, 'duration'>): number {
  return page.duration ?? DEFAULT_PAGE_MS;
}

export interface NoxaraDocument {
  schemaVersion: number;
  id: string;
  name: string;
  kind: DesignKind;
  /** Tamaño en píxeles. */
  width: number;
  height: number;
  /** Unidad con la que se presenta el tamaño a la persona. */
  unit: Unit;
  /** Puntos por pulgada: 72 para pantalla, 300 para impresión. */
  dpi: number;
  pages: Page[];
  /** Pistas de audio (esquema 8). Sin el campo, ninguna. */
  audio?: AudioClip[];
  /** Pistas de audio de la línea de tiempo (esquema 10), de arriba hacia abajo. */
  audioTracks?: AudioTrack[];
  /** Esquema 14. Volumen de la música marcada con `duck` mientras hay voz (0.05–1). Sin el campo, 0.3. */
  duckLevel?: number;
  createdAt: number;
  updatedAt: number;
}

const ASSET_PREFIX = 'asset:';
/** Una familia con este prefijo es una fuente importada: el resto es el id del recurso. */
export const FONT_ASSET_PREFIX = 'nxf-';

export function assetRef(id: string): string {
  return `${ASSET_PREFIX}${id}`;
}

export function assetIdFromRef(ref: string): string | null {
  return ref.startsWith(ASSET_PREFIX) ? ref.slice(ASSET_PREFIX.length) : null;
}

export function fontFamilyFor(assetId: string): string {
  return `${FONT_ASSET_PREFIX}${assetId}`;
}

export function fontAssetIdFrom(family: string): string | null {
  return family.startsWith(FONT_ASSET_PREFIX) ? family.slice(FONT_ASSET_PREFIX.length) : null;
}

/** Recorre objetos e hijos de grupos, de abajo hacia arriba. */
export function walkObjects(objects: readonly DocumentObject[], visit: (object: DocumentObject) => void): void {
  for (const object of objects) {
    visit(object);
    if (object.type === 'group') walkObjects(object.children, visit);
  }
}

/** Una imagen de la página tal como se pinta: su recurso y su edición. */
export interface ImageUse {
  src: string;
  edit: PhotoEdit | null;
}

/** Imágenes que pinta una página: fondo, objetos y marcos con foto. */
export function pageImageUses(page: Page): ImageUse[] {
  const uses: ImageUse[] = [];
  if (page.background.type === 'image') uses.push({ src: page.background.src, edit: page.background.edit ?? null });
  walkObjects(page.objects, (object) => {
    if (object.type === 'image' || (object.type === 'frame' && object.src)) {
      uses.push({ src: object.src as string, edit: object.edit ?? null });
    }
  });
  return uses;
}

/** Ids de los recursos de imagen de una página (objetos, marcos, fondo y máscaras), sin repetir. */
export function collectPageAssetIds(page: Page): string[] {
  const ids = new Set<string>();
  const add = (ref: string | null | undefined) => {
    const id = ref ? assetIdFromRef(ref) : null;
    if (id) ids.add(id);
  };
  for (const use of pageImageUses(page)) {
    add(use.src);
    add(use.edit?.mask?.src);
    add(use.edit?.retouch?.src);
    add(use.edit?.erase?.src);
  }
  return [...ids];
}

function collectEditRefs(doc: NoxaraDocument, pick: (edit: PhotoEdit) => string | null | undefined): string[] {
  const ids = new Set<string>();
  for (const page of doc.pages) {
    for (const use of pageImageUses(page)) {
      const ref = use.edit ? pick(use.edit) : null;
      const id = ref ? assetIdFromRef(ref) : null;
      if (id) ids.add(id);
    }
  }
  return [...ids];
}

/** Ids de las máscaras pintadas del documento. */
export function collectMaskIds(doc: NoxaraDocument): string[] {
  return collectEditRefs(doc, (edit) => edit.mask?.src);
}

/** Ids de los parches de objetos eliminados del documento. */
export function collectRetouchIds(doc: NoxaraDocument): string[] {
  return collectEditRefs(doc, (edit) => edit.retouch?.src);
}

/** Ids de las capas de lo borrado con el Borrador (esquema 9). */
export function collectEraseIds(doc: NoxaraDocument): string[] {
  return collectEditRefs(doc, (edit) => edit.erase?.src);
}

/** Recursos que crea la edición de foto (máscaras, parches y lo borrado): viven y se limpian igual. */
export function collectEditAssetIds(doc: NoxaraDocument): string[] {
  return [...new Set([...collectMaskIds(doc), ...collectRetouchIds(doc), ...collectEraseIds(doc)])];
}

/** Ids de las fuentes importadas que usa una página, sin repetir. */
export function collectPageFontIds(page: Page): string[] {
  const ids = new Set<string>();
  walkObjects(page.objects, (object) => {
    if (object.type !== 'text') return;
    const id = fontAssetIdFrom(object.fontFamily);
    if (id) ids.add(id);
  });
  return [...ids];
}

/** Ids de las fuentes importadas que usa el documento. */
export function collectFontIds(doc: NoxaraDocument): string[] {
  return [...new Set(doc.pages.flatMap(collectPageFontIds))];
}

/** Ids de los recursos de imagen que usa el documento. */
export function collectImageIds(doc: NoxaraDocument): string[] {
  return [...new Set(doc.pages.flatMap(collectPageAssetIds))];
}

/** Ids de los vídeos de una página (esquema 8). */
export function collectPageVideoIds(page: Page): string[] {
  const ids = new Set<string>();
  walkObjects(page.objects, (object) => {
    const id = object.type === 'video' ? assetIdFromRef(object.src) : null;
    if (id) ids.add(id);
  });
  return [...ids];
}

/** Ids de los recursos de vídeo y audio del documento (esquema 8): obligatorios, como las imágenes. */
export function collectMediaIds(doc: NoxaraDocument): string[] {
  const ids = new Set(doc.pages.flatMap(collectPageVideoIds));
  for (const clip of doc.audio ?? []) {
    const id = assetIdFromRef(clip.src);
    if (id) ids.add(id);
  }
  return [...ids];
}

/** Ids de recursos usados por el documento: imágenes, vídeos, audio y fuentes, sin repetir. */
export function collectAssetIds(doc: NoxaraDocument): string[] {
  return [...new Set([...collectImageIds(doc), ...collectMediaIds(doc), ...collectFontIds(doc)])];
}
