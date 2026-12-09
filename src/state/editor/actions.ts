// Verbos del editor. Calculan el cambio con funciones puras y lo aplican por `applyDocument`.
import type { AlignMode, Axis } from '../../core/document/align';
import { DESIGN_DEFAULTS } from '../../core/document/defaults';
import type {
  BaseObject,
  DocumentObject,
  EllipseObject,
  FrameObject,
  Guide,
  ImageObject,
  NoxaraDocument,
  Page,
  PageBackground,
  RectObject,
  TextObject,
  VectorObject,
} from '../../core/document/model';
import { assetRef } from '../../core/document/model';
import { objectFromSeed, seedAspect, type ElementSeed } from '../../core/elements/build';
import type { TextEffectId } from '../../core/document/text-effects';
import { textEffectPatch } from '../../core/document/text-effects';
import { extractStyle, styleFor, type CopiedStyle } from '../../core/document/style-copy';
import { fitFontSize, renumber, toggleList, type ListKind } from '../../core/document/text-lists';
import { checkMeasure, resizeBox, type CheckedMeasure, type MeasureField } from '../../core/document/measures';
import {
  alignInPage,
  bringIntoPageOp,
  distributeInPage,
  packInPage,
  duplicateObjects,
  groupInPage,
  insertObjects,
  moveObjectTo,
  nudgeObjects,
  patchObjects,
  positionInPage,
  removeObjects,
  reorderObjects,
  ungroupInPage,
  type LayerMove,
  type ObjectPatch,
} from '../../core/document/operations';
import { isStraight, nearestStraight, turnBy } from '../../core/document/rotate';
import { flipObject, type FlipAxis } from '../../core/document/flip';
import { groupObjects } from '../../core/document/groups';
import { catalogFont } from '../../fonts/catalog';
import type { PagePosition } from '../../core/document/position';
import { findObject, isLockedInTree, parentOf, replaceObject } from '../../core/document/tree';
import { frameShapeFor, shapeToFrame } from '../../core/document/photo-target';
import { rotatePoint } from '../../core/document/bounds';
import { checkPixelSize } from '../../core/document/units';
import { editForReplacement } from '../../core/photo/replace';
import { newId } from '../../core/ids';
import type { StepKey } from '../../editor-engine/history';
import { t } from '../../i18n/es-MX';
import type { AssetRecord } from '../../storage/types';
import { toastErrorText, toastSuccess } from '../toasts';
import { PASTE_OFFSET, prepareCopies, readClipboard, writeClipboard } from './clipboard';
import { applyDocument, getEngine } from './session';
import { currentPage, useEditor, useViewport } from './store';

const DUPLICATE_OFFSET = 24;
const VIOLET = DESIGN_DEFAULTS.violet;
const VIOLET_LIGHT = DESIGN_DEFAULTS.violetLight;
const ELEMENT_SIDE_RATIO = 1 / 3;

function withPage(doc: NoxaraDocument, pageId: string, page: Page): NoxaraDocument {
  return { ...doc, pages: doc.pages.map((item) => (item.id === pageId ? page : item)) };
}

/** Aplica un cambio de la página actual si de verdad cambió algo. */
function changePage(next: (page: Page) => Page, options: { key?: StepKey; selection?: string[] } = {}): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return;
  getEngine()?.finishTextEditing();
  // Cerrar la edición puede haber dejado texto nuevo: se parte siempre de lo más reciente.
  const fresh = useEditor.getState();
  const latest = currentPage(fresh);
  if (!fresh.doc || !latest) return;
  const changed = next(latest);
  if (changed === latest) return;
  applyDocument(withPage(fresh.doc, latest.id, changed), options);
}

/**
 * Lo seleccionado que no está bloqueado, siempre del mismo nivel: la página o los hijos de un
 * grupo, que se eligen desde capas. Un grupo bloqueado protege a todo lo que lleva dentro.
 */
function editableSelection(): DocumentObject[] {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!page) return [];
  const chosen = new Set(state.selection);
  const top = page.objects.filter((object) => chosen.has(object.id) && !object.locked);
  const [first] = state.selection;
  if (top.length > 0 || !first) return top;
  const parent = parentOf(page.objects, first);
  if (!parent || isLockedInTree(page.objects, parent.id)) return [];
  return parent.children.filter((object) => chosen.has(object.id) && !object.locked);
}

function idsOf(objects: readonly DocumentObject[]): string[] {
  return objects.map((object) => object.id);
}

// ---- Insertar ----

/** Punto del documento que está en el centro de lo visible, dentro de la página. */
function visibleCenter(doc: NoxaraDocument): { x: number; y: number } {
  const { zoom, panX, panY, width, height } = useViewport.getState();
  const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));
  return { x: clamp((width / 2 - panX) / zoom, doc.width), y: clamp((height / 2 - panY) / zoom, doc.height) };
}

/** Evita que varios objetos nuevos caigan exactamente uno encima de otro. */
function freePlace(page: Page, x: number, y: number): { x: number; y: number } {
  let place = { x, y };
  while (page.objects.some((object) => Math.abs(object.x - place.x) < 1 && Math.abs(object.y - place.y) < 1)) {
    place = { x: place.x + DUPLICATE_OFFSET, y: place.y + DUPLICATE_OFFSET };
  }
  return place;
}

function baseFor(
  name: string,
  doc: NoxaraDocument,
  page: Page,
  width: number,
  height: number,
  at?: { x: number; y: number },
): BaseObject {
  const center = at ?? visibleCenter(doc);
  return {
    id: newId(),
    name,
    width,
    height,
    ...freePlace(page, Math.round(center.x - width / 2), Math.round(center.y - height / 2)),
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
  };
}

function insertOne(object: DocumentObject): void {
  changePage((page) => insertObjects(page, [object]), { selection: [object.id] });
}

/**
 * Versión 1.2.2 (tablas y gráficas): objetos armados desde la esquina (0, 0) en una caja de
 * `width` × `height`. Se colocan al centro de lo que se ve, agrupados, en un solo paso.
 */
export function insertBuiltGroup(objects: readonly DocumentObject[], name: string, width: number, height: number): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page || objects.length === 0) return;
  const place = baseFor(name, state.doc, page, width, height);
  const shifted = objects.map((object) => ({ ...object, x: object.x + place.x, y: object.y + place.y }));
  const group = groupObjects(shifted, name);
  if (group) insertOne(group);
}

/** Inserta varios objetos ya hechos (títulos animados, logos del kit…) en un solo paso. */
export function insertReadyObjects(objects: DocumentObject[], selection = objects.map((object) => object.id)): void {
  if (objects.length > 0) changePage((page) => insertObjects(page, objects), { selection });
}

/** Cambia varios objetos de la página actual en un solo paso de deshacer. */
export function patchMany(patches: ObjectPatch[], key?: StepKey): void {
  if (patches.length > 0) changePage((page) => patchObjects(page, patches), key ? { key } : {});
}

/** Sustituye la página actual entera (un paso): fondo y objetos a la vez. */
export function replaceCurrentPage(change: (page: Page) => Page): void {
  changePage(change);
}

/** Propiedades comunes de un objeto nuevo (sin caja), para los que se construyen fuera. */
export function newObjectBase(name: string): Omit<BaseObject, 'x' | 'y' | 'width' | 'height'> {
  return { id: newId(), name, rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };
}

export function insertShape(type: 'rect' | 'ellipse'): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return;
  const side = Math.round(Math.min(state.doc.width, state.doc.height) / 3);
  const style = { stroke: null, strokeWidth: 0, gradient: null };
  if (type === 'rect') {
    const rect: RectObject = {
      ...baseFor(t.editor.names.rect, state.doc, page, side, side),
      ...style,
      type,
      fill: VIOLET,
      cornerRadius: 0,
    };
    insertOne(rect);
  } else {
    const ellipse: EllipseObject = {
      ...baseFor(t.editor.names.ellipse, state.doc, page, side, side),
      ...style,
      type,
      fill: VIOLET_LIGHT,
    };
    insertOne(ellipse);
  }
}

/** Inserta un elemento del catálogo con su proporción, a un tercio del lado menor. */
export function insertElement(seed: ElementSeed, name: string, at?: { x: number; y: number }): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return;
  const side = Math.round(Math.min(state.doc.width, state.doc.height) * ELEMENT_SIDE_RATIO);
  const aspect = seedAspect(seed);
  const width = Math.max(1, Math.round(aspect >= 1 ? side * Math.min(aspect, 2) : side * aspect));
  const height = Math.max(1, Math.round(aspect >= 1 ? width / aspect : side));
  const object = objectFromSeed(seed, baseFor(name, state.doc, page, width, height, at));
  insertOne(object);
}

/** Inserta un SVG ya saneado como objeto editable. */
export function insertVector(vector: Pick<VectorObject, 'viewWidth' | 'viewHeight' | 'parts'>, name: string): void {
  insertElement({ type: 'vector', ...vector }, name);
}

/**
 * Versión 1.2.2: inserta un código QR (dibujo vectorial) a un 40 % del lado corto. Con logo, el
 * QR, un fondo detrás del logo y el logo van agrupados para moverse juntos.
 */
export function insertQrCode(
  vector: Pick<VectorObject, 'viewWidth' | 'viewHeight' | 'parts'>,
  name: string,
  logo?: { src: string; aspect: number; backing: string | null },
): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return;
  const side = Math.max(48, Math.round(Math.min(state.doc.width, state.doc.height) * 0.4));
  const base = baseFor(name, state.doc, page, side, side);
  const qr = objectFromSeed({ type: 'vector', ...vector }, base);
  if (!logo) {
    insertOne(qr);
    return;
  }
  // El logo cubre como máximo el 22 % del lado: con corrección «H» el código se sigue leyendo.
  const box = side * 0.22;
  const width = Math.round(logo.aspect >= 1 ? box : box * logo.aspect);
  const height = Math.round(logo.aspect >= 1 ? box / logo.aspect : box);
  const pad = Math.round(side * 0.02);
  const cx = base.x + side / 2;
  const cy = base.y + side / 2;
  const parts: DocumentObject[] = [qr];
  if (logo.backing) {
    parts.push({
      ...newObjectBase(`${name} · fondo del logo`),
      type: 'rect',
      x: Math.round(cx - width / 2 - pad),
      y: Math.round(cy - height / 2 - pad),
      width: width + 2 * pad,
      height: height + 2 * pad,
      fill: logo.backing,
      stroke: null,
      strokeWidth: 0,
      gradient: null,
      cornerRadius: pad,
    });
  }
  parts.push({ ...newObjectBase(`${name} · logo`), type: 'image', src: logo.src, fit: 'contain', x: Math.round(cx - width / 2), y: Math.round(cy - height / 2), width, height });
  const group = groupObjects(parts, name);
  if (group) insertOne(group);
}

export function backgroundIsDark(background: PageBackground): boolean {
  if (background.type === 'image') return false;
  const color =
    background.type === 'solid' ? background.color : background.type === 'linear' ? background.from : background.base;
  const value = Number.parseInt(color.slice(1, 7).padEnd(6, '0'), 16);
  const [red, green, blue] = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  return 0.299 * red + 0.587 * green + 0.114 * blue < 128;
}

export function insertText(): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return;
  const fontSize = Math.max(12, Math.round(Math.min(state.doc.width, state.doc.height) / 14));
  const width = Math.round(state.doc.width * 0.6);
  const height = Math.round(fontSize * 1.25);
  const text: TextObject = {
    ...baseFor(t.editor.names.text, state.doc, page, width, height),
    type: 'text',
    text: t.editor.names.textPlaceholder,
    fontFamily: 'Inter Variable',
    fontSize,
    fontWeight: 600,
    italic: false,
    underline: false,
    color: backgroundIsDark(page.background) ? DESIGN_DEFAULTS.white : DESIGN_DEFAULTS.ink,
    align: 'left',
    lineHeight: 1.25,
    letterSpacing: 0,
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    curve: 0,
  };
  insertOne(text);
}

export function insertImage(asset: AssetRecord, at?: { x: number; y: number }): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return;
  const aspect = asset.width && asset.height ? asset.width / asset.height : 1;
  const longest = Math.min(state.doc.width, state.doc.height) * 0.6;
  const width = Math.round(aspect >= 1 ? longest : longest * aspect);
  const height = Math.round(aspect >= 1 ? longest / aspect : longest);
  const image: ImageObject = {
    ...baseFor(asset.name, state.doc, page, Math.max(1, width), Math.max(1, height), at),
    type: 'image',
    src: assetRef(asset.id),
    fit: 'contain',
  };
  insertOne(image);
}

/**
 * Inserta un objeto nuevo con la proporción de su archivo, al 60 % del lado corto de la página
 * (como una imagen). Lo usa el vídeo (Etapa 9).
 */
export function insertObjectAt(
  build: (base: BaseObject) => DocumentObject,
  name: string,
  sourceWidth: number,
  sourceHeight: number,
  at?: { x: number; y: number },
): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return;
  const aspect = sourceWidth > 0 && sourceHeight > 0 ? sourceWidth / sourceHeight : 1;
  const longest = Math.min(state.doc.width, state.doc.height) * 0.6;
  const width = Math.max(1, Math.round(aspect >= 1 ? longest : longest * aspect));
  const height = Math.max(1, Math.round(aspect >= 1 ? longest / aspect : longest));
  insertOne(build(baseFor(name, state.doc, page, width, height, at)));
}

/**
 * Sustituye la imagen de un objeto o de un marco y conserva su caja, sus efectos y sus ajustes de
 * luz, color, filtro, giros y volteos. Mejora, bloque 5: lo que solo vale para la foto anterior
 * (recorte, perspectiva, máscara, objetos eliminados y lo borrado) no pasa a la nueva.
 */
export function setObjectImage(id: string, asset: AssetRecord): void {
  const object = findObject(currentPage(useEditor.getState())?.objects ?? [], id);
  const edit = object && (object.type === 'image' || object.type === 'frame') ? editForReplacement(object.edit) : null;
  patchObject(id, { src: assetRef(asset.id), edit } as Partial<ImageObject>);
}

/**
 * «Usar como fondo» (mejora, bloque 5): la foto pasa a ser el fondo de la página (cubriéndola, con
 * su edición) y deja de ser un objeto. Un paso de deshacer.
 */
export function photoToBackground(id: string): boolean {
  const object = findObject(currentPage(useEditor.getState())?.objects ?? [], id);
  if (!object || (object.type !== 'image' && object.type !== 'frame') || !object.src) return false;
  const src = object.src;
  const edit = object.edit ?? null;
  changePage((page) => ({ ...removeObjects(page, [id]), background: { type: 'image', src, fit: 'cover', scale: 1, edit } }), { selection: [] });
  return true;
}

export function clearFrameImage(id: string): void {
  patchObject(id, { src: null } as Partial<FrameObject>);
}

/** ¿Cae el punto dentro de la caja del objeto, teniendo en cuenta su giro? */
function containsPoint(object: DocumentObject, point: { x: number; y: number }): boolean {
  const center = { x: object.x + object.width / 2, y: object.y + object.height / 2 };
  const local = rotatePoint(point, center, -object.rotation);
  return local.x >= object.x && local.x <= object.x + object.width && local.y >= object.y && local.y <= object.y + object.height;
}

/** El marco que se ve bajo un punto de la página: ahí cae una imagen soltada. */
export function frameAt(point: { x: number; y: number }): FrameObject | null {
  const objects = currentPage(useEditor.getState())?.objects ?? [];
  const top = [...objects].reverse().find((object) => object.visible && containsPoint(object, point));
  return top?.type === 'frame' && !top.locked ? top : null;
}

/**
 * Versión 1.2.2: dónde cae una foto soltada en un punto. Un marco, o una figura que puede volverse
 * marco (círculo, cuadrado, estrella, hexágono). `maxArea` evita que una figura grande del fondo
 * se trague la foto al moverla por encima.
 */
export function photoTargetAt(point: { x: number; y: number }, options: { ignore?: string; maxArea?: number } = {}): DocumentObject | null {
  const objects = currentPage(useEditor.getState())?.objects ?? [];
  const top = [...objects].reverse().find((object) => object.id !== options.ignore && object.visible && containsPoint(object, point));
  if (!top || top.locked) return null;
  if (top.type === 'frame') return top;
  if (!frameShapeFor(top)) return null;
  if (options.maxArea !== undefined && top.width * top.height > options.maxArea) return null;
  return top;
}

/** Pone la foto en el marco o convierte la figura en marco con la foto. `remove` quita otro objeto (la foto movida) en el mismo paso. */
export function putPhotoInto(targetId: string, src: string, remove?: string): boolean {
  const page = currentPage(useEditor.getState());
  const target = page ? findObject(page.objects, targetId) : null;
  if (!page || !target) return false;
  let next: DocumentObject | null = null;
  if (target.type === 'frame') next = { ...target, src, edit: editForReplacement(target.edit), fit: 'cover' };
  else next = shapeToFrame(target, src);
  if (!next) return false;
  const filled = next;
  changePage(
    (current) => {
      const replaced = { ...current, objects: replaceObject(current.objects, targetId, () => filled) };
      return remove ? removeObjects(replaced, [remove]) : replaced;
    },
    { selection: [targetId] },
  );
  return true;
}
// ---- Selección ----

export function setSelection(ids: string[]): void {
  useEditor.setState({ selection: ids });
}

export function deleteSelection(): void {
  const ids = idsOf(editableSelection());
  if (ids.length > 0) changePage((page) => removeObjects(page, ids), { selection: [] });
}

export function removeTextObject(id: string): void {
  changePage((page) => removeObjects(page, [id]), { selection: [] });
}

export function duplicateSelection(): void {
  const ids = idsOf(editableSelection());
  if (ids.length === 0) return;
  let created: string[] = [];
  changePage((page) => {
    const result = duplicateObjects(page, ids, DUPLICATE_OFFSET);
    created = result.ids;
    return result.page;
  });
  useEditor.setState({ selection: created });
}

export function copySelection(): boolean {
  const objects = editableSelection();
  if (objects.length === 0) return false;
  writeClipboard(objects);
  pasteCount = 0;
  return true;
}

export function cutSelection(): void {
  if (copySelection()) deleteSelection();
}

let pasteCount = 0;

export function pasteClipboard(): void {
  const objects = readClipboard();
  const doc = useEditor.getState().doc;
  if (objects.length === 0 || !doc) return;
  pasteCount += 1;
  const copies = prepareCopies(objects, PASTE_OFFSET * pasteCount, doc);
  changePage((page) => insertObjects(page, copies), { selection: idsOf(copies) });
}

// ---- Copiar y pegar estilo (versión 1.2.2) ----

let copiedStyle: CopiedStyle | null = null;

export function hasCopiedStyle(): boolean {
  return copiedStyle !== null;
}

/** Guarda el estilo del primer objeto elegido (colores, letra, contorno, sombra). */
export function copyStyle(): boolean {
  const [source] = editableSelection();
  const style = source ? extractStyle(source) : null;
  if (!style) return false;
  copiedStyle = style;
  return true;
}

/** Pasa el estilo guardado a todo lo elegido, en un solo paso de deshacer. */
export async function pasteStyle(): Promise<boolean> {
  const style = copiedStyle;
  const targets = editableSelection();
  if (!style || targets.length === 0) return false;
  const engine = getEngine();
  const texts = targets.filter((target) => target.type === 'text');
  if (style.text && engine && texts.length > 0) await engine.prepareFonts(texts.map((target) => ({ ...(target as TextObject), ...style.text })));
  const patches: ObjectPatch[] = [];
  for (const target of targets) {
    const patch = styleFor(target, style);
    if (!patch) continue;
    if (target.type === 'text' && target.curve === 0 && engine) {
      const next = { ...target, ...patch } as TextObject;
      patches.push({ id: target.id, patch: { ...patch, height: engine.measureText(next).height } });
    } else {
      patches.push({ id: target.id, patch });
    }
  }
  patchMany(patches);
  return patches.length > 0;
}

// ---- Capas, grupos y orden ----

export function reorderSelection(move: LayerMove): void {
  const ids = idsOf(editableSelection());
  if (ids.length > 0) changePage((page) => reorderObjects(page, ids, move));
}

export function reorderOne(id: string, move: LayerMove): void {
  changePage((page) => reorderObjects(page, [id], move));
}

export function duplicateOne(id: string): void {
  useEditor.setState({ selection: [id] });
  duplicateSelection();
}

export function moveLayer(id: string, index: number): void {
  changePage((page) => moveObjectTo(page, id, index));
}

export function groupSelection(): void {
  const ids = idsOf(editableSelection());
  if (ids.length < 2) return;
  let groupId: string | null = null;
  changePage((page) => {
    const result = groupInPage(page, ids, t.editor.names.group);
    groupId = result.id;
    return result.page;
  });
  if (groupId) useEditor.setState({ selection: [groupId] });
}

export function ungroupSelection(): void {
  const ids = idsOf(editableSelection()).filter(Boolean);
  let released: string[] = [];
  changePage((page) => {
    const result = ungroupInPage(page, ids);
    released = result.ids;
    return result.page;
  });
  if (released.length > 0) useEditor.setState({ selection: released });
}

export function alignSelection(mode: AlignMode): void {
  const doc = useEditor.getState().doc;
  const ids = idsOf(editableSelection());
  if (doc && ids.length > 0) changePage((page) => alignInPage(page, ids, mode, doc));
}

export function distributeSelection(axis: Axis): void {
  const ids = idsOf(editableSelection());
  if (ids.length >= 3) changePage((page) => distributeInPage(page, ids, axis));
}

/** Junta lo seleccionado en filas, cada pieza pegada a la otra, sin espacio blanco. */
export function packSelection(): void {
  const ids = idsOf(editableSelection());
  if (ids.length >= 2) changePage((page) => packInPage(page, ids));
}

/** Coloca lo seleccionado (como bloque) en un sitio de la página, con margen. Un paso. */
export function positionSelection(position: PagePosition, margin = 0): void {
  const doc = useEditor.getState().doc;
  const ids = idsOf(editableSelection());
  if (doc && ids.length > 0) changePage((page) => positionInPage(page, ids, position, doc, margin));
}

/** «Traer a la página» (mejora, bloque 4): lo elegido vuelve dentro de la página. Un paso. */
export function bringSelectionIntoPage(): boolean {
  const doc = useEditor.getState().doc;
  const ids = idsOf(editableSelection());
  if (!doc || ids.length === 0) return false;
  let moved = false;
  changePage((page) => {
    const next = bringIntoPageOp(page, ids, doc);
    moved = next !== page;
    return next;
  });
  return moved;
}

/**
 * Cambia la posición o el tamaño desde el inspector con medidas seguras (mejora, bloque 4): ajusta
 * lo que no tiene sentido a sus límites y, con el candado, conserva la proporción. Devuelve si
 * hubo que ajustar el número escrito.
 */
export function setMeasure(id: string, field: MeasureField, value: number, locked: boolean): CheckedMeasure {
  const state = useEditor.getState();
  const page = currentPage(state);
  const object = page ? findObject(page.objects, id) : undefined;
  if (!state.doc || !page || !object) return { value, clamped: null, limit: null };
  const checked = checkMeasure(field, value, state.doc);
  if (field === 'x' || field === 'y') {
    patchObject(id, { [field]: checked.value } as Partial<DocumentObject>);
    return checked;
  }
  const box = resizeBox(object, field, checked.value, locked, state.doc);
  // Sin candado solo cambia el lado escrito (como siempre); con candado, los dos.
  const patch: Partial<DocumentObject> = locked ? { width: box.width, height: box.height } : { [field]: box[field] };
  patchObject(id, patch);
  return box.clamped && !checked.clamped ? { value: field === 'width' ? box.width : box.height, clamped: 'max', limit: field === 'width' ? box.width : box.height } : checked;
}

/** Voltea en su sitio cada objeto elegido que se pueda voltear. Un paso. */
export function flipSelection(axis: FlipAxis): void {
  const objects = editableSelection();
  const patches = objects.flatMap((object) => {
    const flipped = flipObject(object, axis);
    return flipped ? [{ id: object.id, patch: flipped as Partial<DocumentObject> }] : [];
  });
  if (patches.length > 0) changePage((page) => patchObjects(page, patches));
}

/** Gira cada objeto elegido sobre su propio centro (90, -90 o 180 grados). Un paso. */
export function turnSelection(delta: number): void {
  const objects = editableSelection();
  if (objects.length === 0) return;
  changePage((page) => patchObjects(page, objects.map((object) => ({ id: object.id, patch: { rotation: turnBy(object.rotation, delta) } }))));
}

/** Deja derecho (en el múltiplo de 90° más cercano) lo elegido que quedó chueco. Un paso. */
export function straightenSelection(): void {
  const objects = editableSelection().filter((object) => !isStraight(object.rotation));
  if (objects.length === 0) return;
  changePage((page) => patchObjects(page, objects.map((object) => ({ id: object.id, patch: { rotation: nearestStraight(object.rotation) } }))));
}

/** Bloquea o desbloquea todo lo seleccionado (aunque esté bloqueado). Un paso. */
export function setSelectionLocked(locked: boolean): void {
  const page = currentPage(useEditor.getState());
  const ids = useEditor.getState().selection.filter((id) => page && findObject(page.objects, id));
  if (ids.length > 0) changePage((current) => patchObjects(current, ids.map((id) => ({ id, patch: { locked } }))));
}

/** Oculta lo seleccionado (se vuelve a mostrar desde capas). Un paso. */
export function hideSelection(): void {
  const ids = idsOf(editableSelection());
  if (ids.length === 0) return;
  changePage((page) => patchObjects(page, ids.map((id) => ({ id, patch: { visible: false } }))), { selection: [] });
}

/** Selecciona todo lo que se ve y no está bloqueado en la página. */
export function selectAll(): void {
  const page = currentPage(useEditor.getState());
  if (!page) return;
  getEngine()?.finishTextEditing();
  useEditor.setState({ selection: page.objects.filter((object) => object.visible && !object.locked).map((object) => object.id) });
}

/** El objeto de primer nivel que se ve bajo un punto de la página (bloqueado o no). */
export function objectAt(point: { x: number; y: number }): DocumentObject | null {
  const objects = currentPage(useEditor.getState())?.objects ?? [];
  return [...objects].reverse().find((object) => object.visible && containsPoint(object, point)) ?? null;
}

export function nudgeSelection(dx: number, dy: number): void {
  const ids = idsOf(editableSelection());
  if (ids.length > 0) changePage((page) => nudgeObjects(page, ids, dx, dy), { key: { id: 'mover-teclado' } });
}

// ---- Propiedades ----

export function patchObject(id: string, patch: Partial<DocumentObject>, key?: StepKey): void {
  changePage((page) => patchObjects(page, [{ id, patch }]), key ? { key } : {});
}

// ---- Ajustar la letra a la caja (versión 1.2.2) ----

/** Tamaño de letra y alto con los que el texto llena su caja. `null` si no aplica. */
function fittedText(next: TextObject): Pick<TextObject, 'fontSize' | 'height'> | null {
  const engine = getEngine();
  if (!engine || !next.fitHeight || next.curve !== 0 || next.text.trim() === '') return null;
  const target = next.fitHeight;
  const fontSize = fitFontSize((size) => engine.measureText({ ...next, fontSize: size }).height, target, target / Math.max(0.5, next.lineHeight));
  return { fontSize, height: engine.measureText({ ...next, fontSize }).height };
}

/** Si el lienzo cambió un texto ajustado, se reajusta su letra (en el mismo paso de deshacer). */
function withFitting(page: Page, patches: ObjectPatch[]): ObjectPatch[] {
  if (getEngine()?.isEditingText()) return patches;
  return patches.map((entry) => {
    const model = findObject(page.objects, entry.id);
    if (model?.type !== 'text' || !model.fitHeight) return entry;
    const patch = entry.patch as Partial<TextObject>;
    // Al estirar la caja con las esquinas cambia el alto a llenar.
    const scaled = patch.fontSize !== undefined && patch.height !== undefined && patch.fontSize !== model.fontSize;
    const next = { ...model, ...patch, ...(scaled ? { fitHeight: patch.height } : {}) } as TextObject;
    const fitted = fittedText(next);
    return fitted ? { id: entry.id, patch: { ...patch, ...(scaled ? { fitHeight: next.fitHeight } : {}), ...fitted } } : entry;
  });
}

let pendingFit: { ids: string[]; key: StepKey | null; timer: number } | null = null;

/** Mientras se escribe en el lienzo no se toca la letra: se ajusta al salir del texto. */
function refitAfterEditing(ids: string[], key: StepKey | null): void {
  if (pendingFit) window.clearTimeout(pendingFit.timer);
  const tick = () => {
    if (getEngine()?.isEditingText()) {
      pendingFit = { ids, key, timer: window.setTimeout(tick, 300) };
      return;
    }
    pendingFit = null;
    const page = currentPage(useEditor.getState());
    if (!page) return;
    const patches = ids.flatMap((id) => {
      const model = findObject(page.objects, id);
      const fitted = model?.type === 'text' ? fittedText(model) : null;
      return fitted && model && (Math.abs(fitted.fontSize - (model as TextObject).fontSize) > 0.01 || Math.abs(fitted.height - model.height) > 0.5) ? [{ id, patch: fitted }] : [];
    });
    if (patches.length > 0) changePage((current) => patchObjects(current, patches), key ? { key } : {});
  };
  pendingFit = { ids, key, timer: window.setTimeout(tick, 300) };
}

/** Enciende o apaga el ajuste. Al encenderlo, el alto actual de la caja es el que se llena. */
export function setTextFit(id: string, on: boolean, height?: number): void {
  const model = findObject(currentPage(useEditor.getState())?.objects ?? [], id);
  if (model?.type !== 'text') return;
  if (!on) {
    patchObject(id, { fitHeight: null } as Partial<DocumentObject>, { id: `ajuste:${id}` });
    return;
  }
  const next = { ...model, fitHeight: Math.max(8, Math.round(height ?? model.height)) };
  patchObject(id, { fitHeight: next.fitHeight, ...(fittedText(next) ?? {}) } as Partial<DocumentObject>, { id: `ajuste:${id}` });
}

// ---- Listas (versión 1.2.2) ----

export function toggleTextList(id: string, kind: ListKind): void {
  const model = findObject(currentPage(useEditor.getState())?.objects ?? [], id);
  if (model?.type !== 'text') return;
  getEngine()?.finishTextEditing();
  patchText(id, { text: renumber(toggleList(model.text, kind)) });
}

function dropPhotoOnTarget(page: Page, entry: ObjectPatch): boolean {
  const model = page.objects.find((object) => object.id === entry.id);
  if (model?.type !== 'image' || model.locked) return false;
  // Solo al moverla: si cambió de tamaño o de giro es otro gesto.
  const patch = entry.patch as Record<string, unknown>;
  const same = (field: 'width' | 'height' | 'rotation') => patch[field] === undefined || Math.abs((patch[field] as number) - model[field]) < 0.5;
  const shifted = (patch.x !== undefined && patch.x !== model.x) || (patch.y !== undefined && patch.y !== model.y);
  const geometryOnly = Object.keys(patch).every((field) => ['x', 'y', 'width', 'height', 'rotation', 'scaleX', 'scaleY'].includes(field));
  if (!shifted || !geometryOnly || !same('width') || !same('height') || !same('rotation')) return false;
  const moved = { ...model, ...(entry.patch as Partial<ImageObject>) };
  const center = { x: moved.x + moved.width / 2, y: moved.y + moved.height / 2 };
  // Una figura bastante más grande que la foto (un fondo, una tarjeta) no se la traga.
  const target = photoTargetAt(center, { ignore: model.id, maxArea: model.width * model.height * 1.5 });
  return target ? putPhotoInto(target.id, model.src, model.id) : false;
}

/** Parches que llegan del lienzo al terminar un gesto. No cierran la edición de texto. */
export function commitPatches(patches: ObjectPatch[], key: StepKey | null): void {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page) return;
  // Versión 1.2.2: una foto movida encima de un marco o de una figura (círculo, cuadrado…) entra en ella.
  if (patches.length === 1 && dropPhotoOnTarget(page, patches[0] as ObjectPatch)) return;
  const fitted = page.objects.length > 0 ? withFitting(page, patches) : patches;
  if (getEngine()?.isEditingText()) {
    const ids = patches.filter((entry) => (findObject(page.objects, entry.id) as TextObject | undefined)?.fitHeight).map((entry) => entry.id);
    if (ids.length > 0) refitAfterEditing(ids, key);
  }
  const changed = patchObjects(page, fitted);
  if (changed !== page) applyDocument(withPage(state.doc, page.id, changed), { key });
}

/**
 * Cambia un texto y actualiza su caja con lo que mida de verdad. Un texto curvo crece desde
 * su centro; uno recto, desde arriba, porque su alto lo dan las líneas.
 */
export function patchText(id: string, patch: Partial<TextObject>, key?: StepKey): void {
  const state = useEditor.getState();
  const model = currentPage(state) ? findObject(currentPage(state)?.objects ?? [], id) : undefined;
  const engine = getEngine();
  if (model?.type !== 'text' || !engine) {
    patchObject(id, patch, key);
    return;
  }
  const next: TextObject = { ...model, ...patch };
  const curved = next.curve !== 0 || model.curve !== 0;
  if (!curved) {
    // Versión 1.2.2: un texto ajustado a su caja cambia de tamaño de letra en lugar de crecer.
    // Cambiar el tamaño a mano apaga el ajuste.
    const manual = patch.fontSize !== undefined && Boolean(model.fitHeight) && patch.fitHeight === undefined;
    const fitted = patch.fontSize === undefined ? fittedText(next) : null;
    patchObject(id, { ...patch, ...(manual ? { fitHeight: null } : {}), ...(fitted ?? { height: engine.measureText(next).height }) }, key);
    return;
  }
  const straightened = next.curve === 0;
  const measured = engine.measureText(straightened ? { ...next, width: Number.MAX_SAFE_INTEGER / 2 } : next);
  const width = straightened ? Math.ceil(measured.lineWidth) + 2 : measured.width;
  const box = {
    width,
    height: measured.height,
    x: model.x + (model.width - width) / 2,
    y: model.y + (model.height - measured.height) / 2,
  };
  patchObject(id, { ...patch, ...box }, key);
}

/** Espera a la tipografía antes de medir: con otra fuente el texto ocuparía otra caja. */
export async function setTextFont(id: string, fontFamily: string): Promise<void> {
  const model = findObject(currentPage(useEditor.getState())?.objects ?? [], id);
  if (model?.type !== 'text') return;
  await getEngine()?.prepareFonts([{ ...model, fontFamily }]);
  // Versión 1.2.2: las «Más fuentes» se descargan; sin internet se avisa y se usa igual (se verá al volver la conexión).
  if (catalogFont(fontFamily)?.remote && typeof document !== 'undefined' && !document.fonts.check(`16px "${fontFamily}"`)) {
    toastErrorText('No se pudo descargar esa fuente. Revisa tu conexión a internet e inténtalo otra vez.');
  }
  patchText(id, { fontFamily });
}

export function applyTextEffect(id: string, effect: TextEffectId): void {
  const model = findObject(currentPage(useEditor.getState())?.objects ?? [], id);
  if (model?.type === 'text') patchText(id, textEffectPatch(effect, model));
}

export function setHidden(id: string, visible: boolean): void {
  patchObject(id, { visible });
  // Lo oculto no sigue seleccionado: Supr lo borraría sin que se vea. Se recupera desde capas.
  if (!visible) useEditor.setState((state) => ({ selection: state.selection.filter((other) => other !== id) }));
}

/** Al tocar el lienzo se suelta lo oculto elegido desde capas, por la misma razón. */
export function releaseHiddenSelection(): void {
  const state = useEditor.getState();
  const objects = currentPage(state)?.objects ?? [];
  const selection = state.selection.filter((id) => findObject(objects, id)?.visible !== false);
  if (selection.length !== state.selection.length) useEditor.setState({ selection });
}

export function setLocked(id: string, locked: boolean): void {
  patchObject(id, { locked });
}

export function renameObject(id: string, name: string): void {
  const clean = name.trim().slice(0, 200);
  if (clean !== '') patchObject(id, { name: clean });
}

// ---- Página ----

export function goToPage(pageId: string): void {
  getEngine()?.finishTextEditing();
  useEditor.setState({ pageId, selection: [] });
}

export function setBackground(background: PageBackground, key?: StepKey): void {
  changePage((page) => ({ ...page, background }), key ? { key } : {});
}

/** Cambia el tamaño del documento. Devuelve el problema si el tamaño no es válido. */
export function setPageSize(width: number, height: number): boolean {
  const doc = useEditor.getState().doc;
  if (!doc) return false;
  const issue = checkPixelSize(width, height);
  if (issue) {
    toastErrorText(t.editor.inspector.sizeIssue[issue]);
    return false;
  }
  getEngine()?.finishTextEditing();
  if (width !== doc.width || height !== doc.height) applyDocument({ ...doc, width, height });
  return true;
}

// ---- Guías ----

export function addGuide(axis: Guide['axis'], position: number): void {
  const guide: Guide = { id: newId(), axis, position: Math.round(position) };
  changePage((page) => ({ ...page, guides: [...page.guides, guide] }));
}

export function moveGuide(id: string, position: number): void {
  changePage((page) => ({
    ...page,
    guides: page.guides.map((guide) => (guide.id === id ? { ...guide, position: Math.round(position) } : guide)),
  }));
}

export function removeGuide(id: string): void {
  changePage((page) => ({ ...page, guides: page.guides.filter((guide) => guide.id !== id) }));
  toastSuccess(t.editor.guides.removed);
}
