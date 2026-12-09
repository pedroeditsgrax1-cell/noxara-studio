// Operaciones puras sobre un documento NOXARA para el puente MCP (cualquier IA compatible).
// No tocan la base de datos ni la pantalla: reciben un documento y devuelven otro. Todo
// resultado pasa por parseDocument, el mismo validador que abre los archivos .noxara.
import { newId } from '../core/ids';
import { parseDocument } from '../core/document/validate';
import { newPage } from '../core/document/create';
import { DESIGN_DEFAULTS } from '../core/document/defaults';
import { clonePage, patchPage, removePage } from '../core/document/pages';
import { reorderObjects, type LayerMove } from '../core/document/operations';
import { findObject, topLevelIdOf, withNewIds } from '../core/document/tree';
import {
  assetIdFromRef,
  collectAssetIds,
  walkObjects,
  type DocumentObject,
  type NoxaraDocument,
  type Page,
  type PageBackground,
  type EmphasisEffect,
  type MotionEffect,
  type ObjectAnimation,
  type PageTransition,
  EASINGS,
  EMPHASIS_TYPES,
  MAX_EFFECT_MS,
  MAX_PAGE_MS,
  MAX_TRANSITION_MS,
  MIN_EFFECT_MS,
  MIN_PAGE_MS,
  MIN_TRANSITION_MS,
  MOTION_DIRECTIONS,
  MOTION_TYPES,
  TRANSITION_TYPES,
} from '../core/document/model';

/** Error con un mensaje pensado para que la IA lo lea y corrija su petición. */
export class BridgeError extends Error {}

export type PageRef = string | number;

const BASE_DEFAULTS = { rotation: 0, opacity: 1, locked: false, visible: true, shadow: null } as const;
const SHAPE = { fill: DESIGN_DEFAULTS.violet, stroke: null, strokeWidth: 0, gradient: null };

/** Valores por defecto por tipo: la IA solo escribe lo que quiere distinto. */
const TYPE_DEFAULTS: Record<string, Record<string, unknown>> = {
  rect: { ...SHAPE, cornerRadius: 0 },
  ellipse: { ...SHAPE },
  polygon: { ...SHAPE, sides: 6 },
  star: { ...SHAPE, points: 5, innerRatio: 0.45 },
  line: { stroke: DESIGN_DEFAULTS.ink, strokeWidth: 4, dash: 'solid', startCap: 'none', endCap: 'none' },
  text: {
    text: 'Texto',
    fontFamily: 'Inter Variable',
    fontSize: 48,
    fontWeight: 400,
    italic: false,
    underline: false,
    color: DESIGN_DEFAULTS.ink,
    align: 'left',
    lineHeight: 1.25,
    letterSpacing: 0,
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    curve: 0,
  },
  frame: { shape: 'rounded', src: null, fit: 'cover', fill: DESIGN_DEFAULTS.frameFill, stroke: null, strokeWidth: 0 },
  image: { fit: 'cover' },
  group: { children: [] },
};

const MOVES: Record<string, LayerMove> = {
  frente: 'front',
  atras: 'back',
  subir: 'forward',
  bajar: 'backward',
  front: 'front',
  back: 'back',
  forward: 'forward',
  backward: 'backward',
};

/** Acepta 2, «2», el id o el nombre de una página. Las personas cuentan desde 1. */
export function resolvePage(doc: NoxaraDocument, ref: PageRef): Page {
  if (typeof ref === 'number' || /^\d+$/.test(String(ref))) {
    const page = doc.pages[Number(ref) - 1];
    if (!page) throw new BridgeError(`No existe la página ${ref}. El proyecto tiene ${doc.pages.length}.`);
    return page;
  }
  const found = doc.pages.find((page) => page.id === ref) ?? doc.pages.find((page) => page.name === ref);
  if (!found) throw new BridgeError(`No encuentro la página «${ref}».`);
  return found;
}

function describe(object: DocumentObject): Record<string, unknown> {
  const base = {
    id: object.id,
    tipo: object.type,
    nombre: object.name,
    x: Math.round(object.x),
    y: Math.round(object.y),
    ancho: Math.round(object.width),
    alto: Math.round(object.height),
    ...(object.rotation ? { giro: object.rotation } : {}),
    ...(object.locked ? { bloqueado: true } : {}),
    ...(object.visible ? {} : { oculto: true }),
  };
  switch (object.type) {
    case 'text':
      return { ...base, texto: object.text.slice(0, 80), fuente: object.fontFamily, tamano: object.fontSize, color: object.color };
    case 'rect':
    case 'ellipse':
    case 'polygon':
    case 'star':
      return { ...base, relleno: object.gradient ?? object.fill };
    case 'group':
      return { ...base, hijos: object.children.map(describe) };
    default:
      return base;
  }
}

export function summarize(doc: NoxaraDocument) {
  return {
    id: doc.id,
    nombre: doc.name,
    anchoPx: doc.width,
    altoPx: doc.height,
    unidad: doc.unit,
    dpi: doc.dpi,
    paginas: doc.pages.map((page, index) => ({
      numero: index + 1,
      id: page.id,
      nombre: page.name,
      fondo: page.background,
      objetos: page.objects.length,
    })),
  };
}

export function readPage(doc: NoxaraDocument, ref: PageRef, full: boolean) {
  const page = resolvePage(doc, ref);
  return {
    numero: doc.pages.indexOf(page) + 1,
    id: page.id,
    nombre: page.name,
    fondo: page.background,
    objetos: full ? page.objects : page.objects.map(describe),
  };
}

/**
 * Imágenes: se aceptan las que el proyecto ya usa y las de la Biblioteca de Noxara (`library`,
 * que el puente lee antes de cada cambio). Nada de recursos inventados.
 */
function checkAssets(doc: NoxaraDocument, objects: readonly DocumentObject[], library: ReadonlySet<string> = new Set()): void {
  const known = new Set([...collectAssetIds(doc), ...library]);
  const missing: string[] = [];
  walkObjects(objects, (object) => {
    const src = (object as { src?: unknown }).src;
    const id = typeof src === 'string' ? assetIdFromRef(src) : null;
    if (id && !known.has(id)) missing.push(id);
  });
  if (missing.length > 0) {
    throw new BridgeError(
      `No encuentro estas imágenes en la Biblioteca de Noxara: ${missing.join(', ')}. Usa noxara_listar_imagenes para ver los ids, o noxara_importar_imagen para subir una.`,
    );
  }
}

/** Completa lo que falta de un objeto y le da ids nuevos. La validación final decide si es correcto. */
function prepare(raw: unknown): DocumentObject {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new BridgeError('Cada objeto debe ser un objeto JSON.');
  const input = raw as Record<string, unknown>;
  const type = String(input.type ?? '');
  if (!(type in TYPE_DEFAULTS) && type !== 'vector') {
    throw new BridgeError(`Tipo «${type}» desconocido. Usa rect, ellipse, polygon, star, line, text, vector, image, frame o group.`);
  }
  if (type === 'image' && typeof input.src !== 'string') throw new BridgeError('Una imagen necesita «src»: el id de una imagen de la Biblioteca.');
  const object = { ...BASE_DEFAULTS, name: type === 'image' ? 'Imagen' : 'Objeto', ...(TYPE_DEFAULTS[type] ?? {}), ...input, id: newId() } as DocumentObject;
  normalizeSrc(object as unknown as Record<string, unknown>);
  if (object.type === 'group') object.children = (object.children ?? []).map((child) => prepare(child));
  return withNewIds(object);
}

/** La IA puede escribir solo el id de la imagen: se completa como `asset:<id>`. */
function normalizeSrc(target: Record<string, unknown>): void {
  const src = target.src;
  if (typeof src === 'string' && src !== '' && !src.includes(':')) target.src = `asset:${src}`;
}

function validated(doc: NoxaraDocument): NoxaraDocument {
  try {
    return parseDocument(JSON.parse(JSON.stringify(doc)));
  } catch {
    throw new BridgeError(
      'El cambio deja el documento inválido. Revisa tipos, colores (#RRGGBB), números y campos obligatorios; noxara_guia lo explica.',
    );
  }
}

export function addObjects(
  doc: NoxaraDocument,
  ref: PageRef,
  objects: unknown,
  library: ReadonlySet<string> = new Set(),
): { doc: NoxaraDocument; ids: string[] } {
  if (!Array.isArray(objects) || objects.length === 0) throw new BridgeError('Falta la lista de objetos.');
  const next = structuredClone(doc);
  const page = resolvePage(next, ref);
  const made = objects.map(prepare);
  checkAssets(next, made, library);
  page.objects.push(...made);
  return { doc: validated(next), ids: made.map((object) => object.id) };
}

const FIXED_KEYS = new Set(['id', 'type', 'children']);

export function editObject(doc: NoxaraDocument, objectId: string, changes: unknown, library: ReadonlySet<string> = new Set()): NoxaraDocument {
  if (typeof changes !== 'object' || changes === null || Array.isArray(changes)) throw new BridgeError('«cambios» debe ser un objeto JSON.');
  const next = structuredClone(doc);
  for (const page of next.pages) {
    const found = findObject(page.objects, objectId);
    if (!found) continue;
    const target = found as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(changes)) if (!FIXED_KEYS.has(key)) target[key] = value;
    normalizeSrc(target);
    checkAssets(next, [found], library);
    return validated(next);
  }
  throw new BridgeError(`No encuentro el objeto ${objectId}.`);
}

export function deleteObjects(doc: NoxaraDocument, ids: unknown): { doc: NoxaraDocument; removed: number } {
  if (!Array.isArray(ids) || ids.length === 0) throw new BridgeError('Falta la lista de ids.');
  const next = structuredClone(doc);
  const drop = new Set(ids.map(String));
  let removed = 0;
  const prune = (list: DocumentObject[]): DocumentObject[] =>
    list.filter((object) => {
      if (drop.has(object.id)) {
        removed++;
        return false;
      }
      if (object.type === 'group') object.children = prune(object.children);
      return true;
    });
  for (const page of next.pages) page.objects = prune(page.objects);
  if (removed === 0) throw new BridgeError('Ninguno de esos ids existe.');
  return { doc: validated(next), removed };
}

export function reorderObject(doc: NoxaraDocument, objectId: string, move: string): NoxaraDocument {
  const layerMove = MOVES[move];
  if (!layerMove) throw new BridgeError('«mover» debe ser frente, atras, subir o bajar.');
  const index = doc.pages.findIndex((page) => topLevelIdOf(page.objects, objectId) !== undefined);
  const page = doc.pages[index];
  if (!page) throw new BridgeError(`No encuentro el objeto ${objectId}.`);
  const pages = [...doc.pages];
  pages[index] = reorderObjects(page, [objectId], layerMove);
  return validated({ ...doc, pages });
}

export function addPage(
  doc: NoxaraDocument,
  options: { name?: string; background?: PageBackground; duplicateOf?: PageRef },
): { doc: NoxaraDocument; pageId: string; number: number } {
  const next = structuredClone(doc);
  const page =
    options.duplicateOf !== undefined
      ? clonePage(resolvePage(next, options.duplicateOf), options.name)
      : newPage(options.name ?? `Página ${next.pages.length + 1}`);
  if (options.background) page.background = options.background;
  next.pages.push(page);
  return { doc: validated(next), pageId: page.id, number: next.pages.length };
}

export function deletePage(doc: NoxaraDocument, ref: PageRef): NoxaraDocument {
  const page = resolvePage(doc, ref);
  if (doc.pages.length <= 1) throw new BridgeError('Un proyecto necesita al menos una página.');
  const result = removePage(doc, page.id);
  if (!result) throw new BridgeError('No se pudo eliminar la página.');
  return validated(result.doc);
}

export function setPageBackground(doc: NoxaraDocument, ref: PageRef, background: PageBackground): NoxaraDocument {
  const page = resolvePage(doc, ref);
  return validated(patchPage(doc, page.id, { background }));
}

export function renamePage(doc: NoxaraDocument, ref: PageRef, name: string): NoxaraDocument {
  const page = resolvePage(doc, ref);
  if (name.trim() === '') throw new BridgeError('El nombre de la página no puede quedar vacío.');
  return validated(patchPage(doc, page.id, { name: name.trim().slice(0, 200) }));
}

/** Convierte un color (texto) o un objeto de fondo en un fondo de página. */
export function toBackground(value: unknown): PageBackground | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return { type: 'solid', color: value };
  if (typeof value === 'object' && !Array.isArray(value)) return value as PageBackground;
  throw new BridgeError('«fondo» debe ser un color (#RRGGBB) o un objeto de fondo.');
}

// ---- Video (versión 1.2.2): animaciones, duración y transición de cada escena ----

const MOTION_NAMES = new Set<string>(MOTION_TYPES);
const DIRECTION_NAMES = new Set<string>(MOTION_DIRECTIONS);
const EASING_NAMES = new Set<string>(EASINGS);
const EMPHASIS_NAMES = new Set<string>(EMPHASIS_TYPES);
const TRANSITION_NAMES = new Set<string>(TRANSITION_TYPES);

function seconds(value: unknown, what: string): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw new BridgeError(`«${what}» debe ser un número de segundos (0 o más).`);
  return Math.round(number * 1000);
}

function motionFrom(value: unknown, what: string): MotionEffect | null {
  if (value === null || value === undefined || value === 'ninguna') return null;
  const spec = (typeof value === 'string' ? { tipo: value } : value) as Record<string, unknown>;
  const type = String(spec.tipo ?? spec.type ?? '');
  if (!MOTION_NAMES.has(type)) throw new BridgeError(`«${what}.tipo» debe ser uno de: ${MOTION_TYPES.join(', ')}.`);
  const direction = String(spec.direccion ?? spec.direction ?? 'up');
  if (!DIRECTION_NAMES.has(direction)) throw new BridgeError(`«${what}.direccion» debe ser left, right, up o down.`);
  const easing = String(spec.suavizado ?? spec.easing ?? 'ease-out');
  if (!EASING_NAMES.has(easing)) throw new BridgeError(`«${what}.suavizado» debe ser uno de: ${EASINGS.join(', ')}.`);
  const duration = spec.duracion === undefined ? 600 : seconds(spec.duracion, `${what}.duracion`);
  return { type: type as MotionEffect['type'], direction: direction as MotionEffect['direction'], easing: easing as MotionEffect['easing'], duration: Math.min(MAX_EFFECT_MS, Math.max(MIN_EFFECT_MS, duration)) };
}

/**
 * Animación de un objeto: entrada, salida, énfasis, cuándo aparece y cuándo se va (segundos desde
 * el inicio de su página). `null` la quita. Conserva los fotogramas clave que ya tenga.
 */
export function animateObject(doc: NoxaraDocument, objectId: string, spec: unknown): NoxaraDocument {
  const next = structuredClone(doc);
  for (const page of next.pages) {
    const found = findObject(page.objects, objectId);
    if (!found) continue;
    if (spec === null) {
      delete (found as { animation?: unknown }).animation;
      return validated(next);
    }
    if (typeof spec !== 'object' || Array.isArray(spec)) throw new BridgeError('«animacion» debe ser un objeto JSON o null.');
    const input = spec as Record<string, unknown>;
    const start = input.inicio === undefined ? 0 : seconds(input.inicio, 'inicio');
    const end = input.fin === undefined || input.fin === null ? null : seconds(input.fin, 'fin');
    if (end !== null && end <= start) throw new BridgeError('«fin» tiene que ser después de «inicio».');
    let emphasis: EmphasisEffect | null = null;
    if (input.enfasis !== undefined && input.enfasis !== null && input.enfasis !== 'ninguno') {
      const raw = (typeof input.enfasis === 'string' ? { tipo: input.enfasis } : input.enfasis) as Record<string, unknown>;
      const type = String(raw.tipo ?? '');
      if (!EMPHASIS_NAMES.has(type)) throw new BridgeError(`«enfasis.tipo» debe ser uno de: ${EMPHASIS_TYPES.join(', ')}.`);
      const duration = raw.duracion === undefined ? 1200 : seconds(raw.duracion, 'enfasis.duracion');
      emphasis = { type: type as EmphasisEffect['type'], duration: Math.min(MAX_EFFECT_MS, Math.max(MIN_EFFECT_MS, duration)) };
    }
    const previous = (found as { animation?: ObjectAnimation }).animation;
    const animation: ObjectAnimation = {
      start,
      end,
      enter: motionFrom(input.entrada, 'entrada'),
      exit: motionFrom(input.salida, 'salida'),
      emphasis,
      keyframes: previous?.keyframes ?? [],
    };
    (found as { animation?: ObjectAnimation }).animation = animation;
    return validated(next);
  }
  throw new BridgeError(`No encuentro el objeto ${objectId}.`);
}

/** Duración de una escena (página) en segundos y la transición con la que entra. */
export function setPageTiming(doc: NoxaraDocument, ref: PageRef, spec: { duracion?: unknown; transicion?: unknown }): NoxaraDocument {
  const page = resolvePage(doc, ref);
  const patch: Partial<Page> = {};
  if (spec.duracion !== undefined) {
    const duration = seconds(spec.duracion, 'duracion');
    if (duration < MIN_PAGE_MS || duration > MAX_PAGE_MS) throw new BridgeError(`«duracion» va de ${MIN_PAGE_MS / 1000} a ${MAX_PAGE_MS / 1000} segundos.`);
    patch.duration = duration;
  }
  if (spec.transicion !== undefined) {
    const raw = (typeof spec.transicion === 'string' ? { tipo: spec.transicion } : spec.transicion) as Record<string, unknown> | null;
    const type = String(raw?.tipo ?? 'none');
    if (!TRANSITION_NAMES.has(type)) throw new BridgeError(`«transicion.tipo» debe ser uno de: ${TRANSITION_TYPES.join(', ')}.`);
    const duration = raw?.duracion === undefined ? 600 : seconds(raw.duracion, 'transicion.duracion');
    patch.transition = { type: type as PageTransition['type'], duration: Math.min(MAX_TRANSITION_MS, Math.max(MIN_TRANSITION_MS, duration)) };
  }
  return validated({ ...doc, pages: doc.pages.map((item) => (item.id === page.id ? { ...item, ...patch } : item)) });
}
