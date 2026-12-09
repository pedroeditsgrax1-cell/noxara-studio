// Motor del lienzo. Sin React. El modelo manda: `sync` lleva el lienzo al estado del
// documento, y los gestos solo se devuelven al modelo cuando terminan.
import { ActiveSelection, Point, util, type FabricObject, type Textbox, type Transform } from 'fabric';
import { assetIdFromRef, pageDuration, pageImageUses, type DocumentObject, type PageBackground, type TextObject } from '../core/document/model';
import { imageKey } from '../core/photo/keys';
import { pullStraight } from '../core/document/rotate';
import { findObject, isLockedInTree } from '../core/document/tree';
import { frameToPatch } from './geometry';
import {
  PROPORTIONAL_ONLY,
  canUpdateInPlace,
  createNode,
  isArcText,
  isGroupNode,
  isTextNode,
  measureTextBox,
  nodeId,
  paintEditingAids,
  updateNode,
  type ConvertContext,
} from './convert';
import { installControls } from './controls';
import { attachGestures } from './gestures';
import { fontKeys, loadFonts } from './fonts';
import { ImageStore, type PreviewImage } from './image-store';
import { ImageBox } from './image-object';
import { FrameBox } from './vector-object';
import { PosterProvider, VideoBox, VideoStore } from './video-store';
import { palette, setPalette } from './palette';
import { nodeFrame, readNode, readText } from './read';
import { SnapSession } from './snapping';
import { StageCanvas } from './stage-canvas';
import type { EditorEngine, EngineCallbacks, HelperOptions, PageContext, StageColors } from './types';
import { centeredViewport, fitViewport, stepZoom, zoomAt, type Viewport } from './viewport';

const FIT_PADDING = 48;
const FIT_PADDING_NARROW = 16;
const NARROW_VIEW = 560;
const TEXT_FLUSH_MS = 250;
const SNAP_ROTATION = 15;
/** Doble toque: dos toques de menos de 300 ms, a menos de 12 px de su inicio y 40 px entre sí. */
const TAP_MAX_MS = 300;
const TAP_SLOP = 12;
const DOUBLE_TAP_MS = 400;
const DOUBLE_TAP_SLOP = 40;

function isTouch(event: Event): boolean {
  return (typeof TouchEvent !== 'undefined' && event instanceof TouchEvent) || (event instanceof PointerEvent && event.pointerType === 'touch');
}

function touchPoint(event: Event): { clientX: number; clientY: number } {
  if (typeof TouchEvent !== 'undefined' && event instanceof TouchEvent) return event.changedTouches[0] ?? event.touches[0] ?? { clientX: 0, clientY: 0 };
  return event as MouseEvent;
}

const pointX = (event: Event) => touchPoint(event).clientX;
const pointY = (event: Event) => touchPoint(event).clientY;

const DEFAULT_HELPERS: HelperOptions = { grid: false, gridSize: 50, snap: true, guides: true };

/** Texto de un grupo en edición: se trabaja en una copia encima, sin desarmar el grupo. */
interface ChildEdit {
  overlay: Textbox;
  childId: string;
}

const isTextLike = (node: FabricObject) => isTextNode(node) || isArcText(node);
/** Foto suelta: el doble clic en un marco no abre la edición, para no chocar con él. */
const isPhoto = (node: FabricObject) => node instanceof ImageBox && !(node instanceof FrameBox) && !(node instanceof VideoBox);

/** El hijo de ese tipo que hay bajo un punto, buscando también en subgrupos. */
function childAt(group: FabricObject, point: Point, accepts: (node: FabricObject) => boolean): FabricObject | null {
  if (!isGroupNode(group)) return null;
  for (const child of [...group.getObjects()].reverse()) {
    if (!child.visible) continue;
    if (isGroupNode(child)) {
      const found = childAt(child, point, accepts);
      if (found) return found;
      continue;
    }
    if (!accepts(child)) continue;
    const local = util.transformPoint(point, util.invertTransform(child.calcTransformMatrix()));
    if (Math.abs(local.x) <= child.width / 2 && Math.abs(local.y) <= child.height / 2) return child;
  }
  return null;
}

function childNode(group: FabricObject, id: string): FabricObject | null {
  if (!isGroupNode(group)) return null;
  for (const child of group.getObjects()) {
    if (nodeId(child) === id) return child;
    const inner = childNode(child, id);
    if (inner) return inner;
  }
  return null;
}

class CanvasEngine implements EditorEngine {
  private readonly host: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly canvas: StageCanvas;
  private readonly images: ImageStore;
  private readonly videos: VideoStore;
  private readonly posters: PosterProvider;
  private readonly nodes = new Map<string, FabricObject>();
  private readonly models = new Map<string, DocumentObject>();
  private readonly detachGestures: () => void;
  private readonly resizeObserver: ResizeObserver;

  private context: PageContext | null = null;
  private pageId: string | null = null;
  private readOnly = false;
  private helpers = DEFAULT_HELPERS;
  private viewport: Viewport = { zoom: 1, panX: 0, panY: 0, width: 1, height: 1 };
  /** Mientras la persona no mueva la vista, el lienzo se reencuadra al cambiar de tamaño. */
  private fitted = true;
  private panMode = false;

  private interacting = false;
  private syncPending = false;
  private modified: FabricObject | null = null;
  private snap: SnapSession | null = null;
  /** Los cambios de selección hechos por el propio motor no se anuncian. */
  private muted = false;

  private editing: Textbox | null = null;
  private childEdit: ChildEdit | null = null;
  private editingHeight = 0;
  private textTimer = 0;
  private textSession = 0;

  private liveFrame = 0;
  private viewportFrame = 0;
  private disposed = false;
  private readonly readyFonts = new Set<string>();
  private backgroundImage: { src: string; preview: PreviewImage | null } | null = null;

  constructor(host: HTMLElement, callbacks: EngineCallbacks) {
    installControls();
    this.host = host;
    this.callbacks = callbacks;
    this.images = new ImageStore(callbacks.loadAsset);
    this.videos = new VideoStore(callbacks.loadAsset);
    this.posters = new PosterProvider(this.videos, () => {
      if (!this.disposed) this.canvas.requestRenderAll();
    });
    const element = document.createElement('canvas');
    host.appendChild(element);
    this.canvas = new StageCanvas(element, {
      width: host.clientWidth,
      height: host.clientHeight,
      renderOnAddRemove: false,
      preserveObjectStacking: true,
      selectionColor: palette.selectionWash,
      selectionBorderColor: palette.accent,
      selectionLineWidth: 1.5,
      // Sin deformar: Mayús solo sirve para sumar a la selección y girar por pasos.
      uniScaleKey: null,
      altActionKey: null,
      centeredRotation: true,
      stopContextMenu: true,
      fireMiddleClick: false,
    });
    this.bindCanvasEvents();
    this.detachGestures = attachGestures({
      element: host,
      getViewport: () => this.viewport,
      setViewport: (viewport) => this.applyViewport(viewport, false),
      isPanMode: () => this.panMode,
      cancelPointerGesture: () => {
        this.canvas.cancelPointerGesture();
        this.endGesture();
      },
      setCursor: (cursor) => {
        this.canvas.upperCanvasEl.style.cursor = cursor ?? this.canvas.defaultCursor;
      },
    });
    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(host);
    this.viewport = { ...this.viewport, width: host.clientWidth, height: host.clientHeight };
  }

  // ---- Del modelo al lienzo ----

  private get convertContext(): ConvertContext {
    return {
      images: this.images,
      readOnly: this.readOnly,
      onImageReady: () => this.canvas.requestRenderAll(),
      videos: this.posters,
    };
  }

  sync(context: PageContext): void {
    this.context = context;
    if (this.interacting) {
      this.syncPending = true;
      return;
    }
    const { page, width, height } = context;
    const pageChanged = page.id !== this.pageId;
    this.canvas.look = { width, height, background: page.background, image: this.pageImage(page.background) };
    if (pageChanged) this.clearPage();
    this.pageId = page.id;

    const wanted = page.objects;
    const wantedIds = new Set(wanted.map((object) => object.id));
    const stale = [...this.nodes.keys()].filter((id) => !wantedIds.has(id));
    const changed = wanted.filter((model) => this.models.get(model.id) !== model);

    // Los hijos de una selección múltiple tienen coordenadas relativas a ella.
    if ((changed.length > 0 || stale.length > 0) && this.canvas.getActiveObject() instanceof ActiveSelection) {
      this.quietly(() => this.canvas._discardActiveObject());
    }
    for (const id of stale) this.removeNode(id);
    const context2 = this.convertContext;
    for (const model of changed) this.applyModel(model, context2);
    this.applyOrder(wanted);
    if (this.timeFilter !== null) this.applyTimeFilter();
    this.releaseUnusedImages(page);
    if (pageChanged || fontKeys(changed).some((key) => !this.readyFonts.has(key))) void this.loadFonts(pageChanged ? wanted : changed);
    if (pageChanged && this.fitted) this.fit();
    this.canvas.requestRenderAll();
  }

  /**
   * Suelta lo que la página ya no usa, pero solo cuando lo nuevo está listo: una imagen
   * sustituida se sigue pintando hasta entonces, y cerrarla antes rompería el dibujo.
   */
  private releaseUnusedImages(page: PageContext['page']): void {
    const uses = pageImageUses(page);
    const keys = new Set(uses.map((use) => imageKey(use.src, use.edit)));
    // Lo que se procesaba para un estado anterior ya no hace falta: se cancela ya.
    this.images.cancelExcept(keys);
    void Promise.all(uses.map((use) => this.images.getFor(use.src, use.edit))).then(() => {
      if (this.context?.page === page && !this.disposed) this.images.retain(keys);
    });
  }

  /** Imagen del fondo. Mientras llega la nueva se sigue viendo la anterior, no un hueco. */
  private pageImage(background: PageBackground): PreviewImage | null {
    if (background.type !== 'image') {
      this.backgroundImage = null;
      return null;
    }
    const src = imageKey(background.src, background.edit);
    if (this.backgroundImage?.src === src) return this.backgroundImage.preview;
    const previous = this.backgroundImage?.preview ?? null;
    this.backgroundImage = { src, preview: previous };
    if (assetIdFromRef(background.src)) {
      void this.images.getFor(background.src, background.edit).then((preview) => {
        if (this.backgroundImage?.src !== src || this.disposed) return;
        this.backgroundImage.preview = preview;
        const { look } = this.canvas;
        if (look) this.canvas.look = { ...look, image: preview };
        this.canvas.requestRenderAll();
      });
    }
    return null;
  }

  private applyModel(model: DocumentObject, context: ConvertContext): void {
    const node = this.nodes.get(model.id);
    const previous = this.models.get(model.id);
    if (node && node === this.editing) {
      this.models.set(model.id, model);
      return;
    }
    if (node && previous && canUpdateInPlace(previous, model)) {
      updateNode(node, model, context);
    } else {
      if (node) this.removeNode(model.id);
      const created = createNode(model, context);
      this.nodes.set(model.id, created);
      this.canvas.add(created);
      this.hideEditedChild(created);
    }
    this.models.set(model.id, model);
  }

  /** Reconstruir un grupo devuelve al hijo que se está editando en la copia de encima. */
  private hideEditedChild(group: FabricObject): void {
    const edit = this.childEdit;
    const child = edit ? childNode(group, edit.childId) : null;
    if (child) child.visible = false;
  }

  private removeNode(id: string): void {
    const node = this.nodes.get(id);
    if (!node) return;
    if (this.canvas.getActiveObject() === node) this.quietly(() => this.canvas._discardActiveObject());
    this.canvas.remove(node);
    this.nodes.delete(id);
    this.models.delete(id);
  }

  private clearPage(): void {
    this.quietly(() => this.canvas._discardActiveObject());
    for (const id of [...this.nodes.keys()]) this.removeNode(id);
  }

  private applyOrder(wanted: readonly DocumentObject[]): void {
    const order: FabricObject[] = wanted.map((model) => this.nodes.get(model.id)).filter((node) => node !== undefined);
    if (this.childEdit) order.push(this.childEdit.overlay);
    const current = this.canvas.getObjects();
    if (order.length === current.length && order.every((node, index) => node === current[index])) return;
    this.canvas._objects = order;
  }

  /** Las medidas del texto dependen de la fuente: se repiten cuando llega. */
  private async loadFonts(models: readonly DocumentObject[]): Promise<void> {
    const families = await loadFonts(models, this.callbacks.loadAsset);
    for (const key of fontKeys(models)) this.readyFonts.add(key);
    if (families.size === 0 || this.disposed) return;
    const context = this.convertContext;
    // Se recorre una copia: reconstruir un grupo vuelve a escribir en este mapa.
    for (const [id, model] of [...this.models]) {
      const node = this.nodes.get(id);
      if (node && node !== this.editing) {
        if (model.type === 'text') updateNode(node, model, context);
        if (model.type === 'group') this.rebuild(model, context);
      }
    }
    this.canvas.requestRenderAll();
  }

  async prepareFonts(models: readonly DocumentObject[]): Promise<void> {
    await loadFonts(models, this.callbacks.loadAsset);
    for (const key of fontKeys(models)) this.readyFonts.add(key);
  }

  private rebuild(model: DocumentObject, context: ConvertContext): void {
    const selected = this.selectedIds();
    this.removeNode(model.id);
    this.applyModel(model, context);
    if (this.context) this.applyOrder(this.context.page.objects);
    if (selected.includes(model.id)) this.select(selected);
  }

  // ---- Selección ----

  private quietly(work: () => void): void {
    const wasMuted = this.muted;
    this.muted = true;
    try {
      work();
    } finally {
      this.muted = wasMuted;
    }
  }

  private selectedIds(): string[] {
    return this.canvas
      .getActiveObjects()
      .map((node) => nodeId(node))
      .filter((id) => id !== undefined);
  }

  select(ids: readonly string[]): void {
    // Con un texto de grupo en edición, lo activo es su copia: elegir otra cosa la cerraría.
    if (this.interacting || this.childEdit) return;
    const topLevel = this.context?.page.objects ?? [];
    const present = ids.flatMap((id) => {
      const object = topLevel.find((item) => item.id === id || (item.type === 'group' && findObject(item.children, id)));
      return object?.visible ? [object.id] : [];
    });
    const unique = [...new Set(present)];
    // En una selección múltiple un bloqueado se movería con los demás: se deja fuera.
    const usable = unique.length > 1 ? unique.filter((id) => !this.models.get(id)?.locked) : unique;
    const nodes = usable.map((id) => this.nodes.get(id)).filter((node) => node !== undefined);
    const current = this.canvas.getActiveObjects();
    if (nodes.length === current.length && nodes.every((node) => current.includes(node))) return;
    this.quietly(() => {
      this.canvas._discardActiveObject();
      const [first] = nodes;
      if (nodes.length === 1 && first) {
        this.canvas._setActiveObject(first);
      } else if (nodes.length > 1) {
        const selection = new ActiveSelection(nodes, { canvas: this.canvas });
        selection.setControlsVisibility(PROPORTIONAL_ONLY);
        this.canvas._setActiveObject(selection);
      }
    });
    this.canvas.requestRenderAll();
  }

  private onSelectionEvent(): void {
    const active = this.canvas.getActiveObject();
    if (active instanceof ActiveSelection) active.setControlsVisibility(PROPORTIONAL_ONLY);
    if (!this.muted) this.callbacks.onSelection(this.selectedIds());
  }

  // ---- Gestos sobre objetos ----

  private bindCanvasEvents(): void {
    const { canvas } = this;
    const onSelection = () => this.onSelectionEvent();
    canvas.on('selection:created', onSelection);
    canvas.on('selection:updated', onSelection);
    canvas.on('selection:cleared', onSelection);
    canvas.on('before:transform', ({ transform }) => this.beginGesture(transform));
    canvas.on('object:moving', ({ target }) => this.onMoving(target));
    canvas.on('object:scaling', ({ target, transform }) => this.onScaling(target, transform));
    canvas.on('object:rotating', ({ target, e }) => this.onRotating(target, e));
    canvas.on('object:resizing', ({ target }) => this.publishLive(target));
    // Dentro de este evento Fabric aún no terminó el gesto: se anota y se lee al soltar.
    canvas.on('object:modified', ({ target }) => {
      this.modified = target;
    });
    // Con un hijo elegido desde capas, lo activo en el lienzo ya es su grupo: tocarlo no
    // cambia la selección de Fabric, pero para la persona sí elige el grupo.
    canvas.on('mouse:down', ({ target }) => {
      if (target && !this.childEdit && target === canvas.getActiveObject() && isGroupNode(target) && !this.muted) {
        this.callbacks.onSelection(this.selectedIds());
      }
    });
    canvas.on('mouse:up', (event) => {
      queueMicrotask(() => this.endGesture());
      this.onTouchTap(event);
    });
    canvas.on('mouse:down', ({ e }) => {
      if (isTouch(e)) this.tapStart = { time: performance.now(), x: pointX(e), y: pointY(e) };
    });
    canvas.on('mouse:dblclick', ({ target, scenePoint }) => {
      if (target && target !== this.editing) this.enterText(target, scenePoint);
    });
    canvas.on('text:changed', ({ target }) => this.onTextChanged(target));
    canvas.on('text:editing:exited', ({ target }) => this.onTextExited(target));
  }

  // ---- Doble toque con el dedo (mejora, bloque 4) ----
  // Con `touch-action: none` el navegador no siempre convierte dos toques en doble clic: se mira
  // aquí. Dos toques cortos, quietos y seguidos sobre el mismo objeto valen como doble clic.

  private tapStart: { time: number; x: number; y: number } | null = null;
  private lastTap: { time: number; x: number; y: number; target: FabricObject } | null = null;

  private onTouchTap({ e, target, scenePoint }: { e: Event; target?: FabricObject; scenePoint: Point }): void {
    const start = this.tapStart;
    this.tapStart = null;
    if (!isTouch(e) || !start || !target) {
      this.lastTap = null;
      return;
    }
    const now = performance.now();
    const x = pointX(e);
    const y = pointY(e);
    const still = Math.hypot(x - start.x, y - start.y) <= TAP_SLOP && now - start.time <= TAP_MAX_MS;
    if (!still) {
      this.lastTap = null;
      return;
    }
    const last = this.lastTap;
    if (last && last.target === target && now - last.time <= DOUBLE_TAP_MS && Math.hypot(x - last.x, y - last.y) <= DOUBLE_TAP_SLOP) {
      this.lastTap = null;
      // Tras soltar: Fabric termina antes lo suyo (elegir el objeto).
      queueMicrotask(() => {
        if (target !== this.editing && !this.disposed) this.enterText(target, scenePoint);
      });
      return;
    }
    this.lastTap = { time: now, x, y, target };
  }

  private beginGesture(transform: Transform): void {
    this.interacting = true;
    this.snap = null;
    const { context } = this;
    if (!context || !this.helpers.snap) return;
    const target = transform.target;
    const selected = this.selectedIds()
      .map((id) => this.models.get(id))
      .filter((model) => model !== undefined);
    this.snap = new SnapSession({
      page: context.page,
      size: { width: context.width, height: context.height },
      selected,
      helpers: this.helpers,
      target,
    });
  }

  private onMoving(target: FabricObject): void {
    if (this.snap) this.canvas.snapLines = this.snap.move(target, this.viewport.zoom);
    this.publishLive(target);
  }

  private onScaling(target: FabricObject, transform: Transform): void {
    if (this.snap) this.canvas.snapLines = this.snap.resize(target, transform, this.viewport.zoom);
    this.publishLive(target);
  }

  private onRotating(target: FabricObject, event: Event): void {
    // Mayús: de 15 en 15. Alt: giro libre. Si no, como un nivel: se pega derecho en 0/90/180/270.
    const keys = event as MouseEvent;
    const angle = keys.shiftKey
      ? Math.round(target.angle / SNAP_ROTATION) * SNAP_ROTATION
      : keys.altKey
        ? target.angle
        : pullStraight(target.angle);
    if (angle !== target.angle) {
      target.rotate(angle);
      target.setCoords();
    }
    this.publishLive(target);
  }

  private publishLive(target: FabricObject): void {
    if (this.liveFrame) return;
    this.liveFrame = requestAnimationFrame(() => {
      this.liveFrame = 0;
      const id = nodeId(target);
      const model = id ? this.models.get(id) : undefined;
      if (!model || !this.interacting) return;
      const { x, y, width, height, rotation } = { ...model, ...frameToPatch(model, nodeFrame(target)) };
      this.callbacks.onLive({ x, y, width, height, rotation });
    });
  }

  private endGesture(): void {
    if (!this.interacting) return;
    this.interacting = false;
    this.snap = null;
    this.canvas.snapLines = [];
    this.callbacks.onLive(null);
    if (this.liveFrame) {
      cancelAnimationFrame(this.liveFrame);
      this.liveFrame = 0;
    }
    const target = this.modified;
    this.modified = null;
    if (target) this.commitTarget(target);
    if (this.syncPending) {
      this.syncPending = false;
      if (this.context) this.sync(this.context);
    }
    this.canvas.requestRenderAll();
  }

  private commitTarget(target: FabricObject): void {
    const ids = this.selectedIds();
    const objects = target instanceof ActiveSelection ? target.getObjects() : [target];
    // Al soltar la selección múltiple sus hijos recuperan coordenadas de página.
    if (target instanceof ActiveSelection) this.quietly(() => this.canvas._discardActiveObject());
    const patches = objects.flatMap((node) => {
      const id = nodeId(node);
      const model = id ? this.models.get(id) : undefined;
      return id && model ? [{ id, patch: readNode(node, model) }] : [];
    });
    if (patches.length > 0) this.callbacks.onCommit(patches, null);
    this.select(ids);
  }

  // ---- Texto ----

  private enterText(target: FabricObject, point: Point): void {
    if (this.readOnly) return;
    if (isGroupNode(target)) {
      const child = childAt(target, point, isTextLike);
      if (child) {
        this.enterChildText(child);
        return;
      }
      const photo = childAt(target, point, isPhoto);
      const photoId = photo ? nodeId(photo) : undefined;
      const page = this.context?.page;
      if (photoId && page && !isLockedInTree(page.objects, photoId)) this.callbacks.onEditPhoto(photoId);
      return;
    }
    // Versión 1.2.2: doble clic en un marco: acomodar su foto (lo decide el editor).
    if (isPhoto(target) || target instanceof FrameBox) {
      const id = nodeId(target);
      if (id) this.callbacks.onEditPhoto(id);
      return;
    }
    if (isArcText(target)) {
      const id = nodeId(target);
      if (id) this.callbacks.onEditCurvedText(id);
      return;
    }
    if (isTextNode(target)) this.startEditing(target);
  }

  /** Abre una copia del texto justo encima del hijo, con su mismo giro y sin desagrupar. */
  private enterChildText(child: FabricObject): void {
    const id = nodeId(child);
    const page = this.context?.page;
    const model = id && page ? findObject(page.objects, id) : undefined;
    if (!id || !page || model?.type !== 'text' || isLockedInTree(page.objects, id)) return;
    if (isArcText(child)) {
      this.callbacks.onEditCurvedText(id);
      return;
    }
    const placed = util.qrDecompose(child.calcTransformMatrix());
    const overlay = createNode({ ...model, shadow: null, opacity: 1 }, this.convertContext);
    if (!isTextNode(overlay)) return;
    overlay.set({ left: placed.translateX, top: placed.translateY, angle: placed.angle });
    overlay.setCoords();
    child.visible = false;
    this.childEdit = { overlay, childId: id };
    this.canvas.add(overlay);
    this.quietly(() => {
      this.canvas._discardActiveObject();
      this.canvas._setActiveObject(overlay);
    });
    this.startEditing(overlay);
  }

  private startEditing(target: Textbox): void {
    target.editable = true;
    this.editing = target;
    this.editingHeight = target.height;
    this.textSession += 1;
    target.enterEditing();
    // Tras este evento Fabric selecciona la palabra del doble clic: se elige todo después.
    queueMicrotask(() => {
      if (this.editing !== target) return;
      target.selectAll();
      this.canvas.requestRenderAll();
    });
  }

  private onTextChanged(target: FabricObject): void {
    if (target !== this.editing || !isTextNode(target)) return;
    // El borde superior se queda quieto aunque el texto gane o pierda líneas.
    const grown = (target.height - this.editingHeight) / 2;
    this.editingHeight = target.height;
    if (grown !== 0) {
      const radians = util.degreesToRadians(target.angle);
      target.set({ left: target.left - Math.sin(radians) * grown, top: target.top + Math.cos(radians) * grown });
      target.setCoords();
    }
    window.clearTimeout(this.textTimer);
    this.textTimer = window.setTimeout(() => this.flushText(), TEXT_FLUSH_MS);
  }

  flushText(): void {
    window.clearTimeout(this.textTimer);
    const node = this.editing;
    const id = node ? nodeId(node) : undefined;
    const model = id && this.context ? findObject(this.context.page.objects, id) : undefined;
    if (!node || !id || model?.type !== 'text') return;
    // Salir sin cambiar nada no es un cambio: ni paso de historial ni guardado.
    const patch = this.childEdit
      ? node.text === model.text
        ? null
        : { text: node.text, height: node.height }
      : readText(node, model);
    if (patch) this.callbacks.onCommit([{ id, patch }], { id: `texto:${this.textSession}`, sticky: true });
  }

  private onTextExited(target: FabricObject): void {
    if (target !== this.editing || !isTextNode(target)) return;
    this.flushText();
    this.editing = null;
    target.editable = false;
    const id = nodeId(target);
    if (this.childEdit?.overlay === target) {
      this.closeChildEdit(target);
      if (id && target.text.trim() === '') this.callbacks.onRemoveEmptyText(id);
    } else if (id && target.text.trim() === '') this.callbacks.onRemoveEmptyText(id);
    else if (id) {
      const model = this.models.get(id);
      if (model) updateNode(target, model, this.convertContext);
    }
    this.canvas.requestRenderAll();
  }

  private closeChildEdit(overlay: Textbox): void {
    const edit = this.childEdit;
    if (!edit) return;
    this.childEdit = null;
    for (const node of this.nodes.values()) {
      const child = childNode(node, edit.childId);
      if (child) {
        child.visible = true;
        child.set('dirty', true);
      }
    }
    // Fabric aún está soltando la copia: se retira cuando termine.
    queueMicrotask(() => {
      const stillActive = this.canvas.getActiveObject() === overlay;
      if (stillActive) this.quietly(() => this.canvas._discardActiveObject());
      this.canvas.remove(overlay);
      this.canvas.requestRenderAll();
      if (stillActive) this.callbacks.onChildEditClosed();
    });
  }

  finishTextEditing(): void {
    this.editing?.exitEditing();
  }

  refocusText(): void {
    this.editing?.hiddenTextarea?.focus();
  }

  /** Mejora, bloque 4: entra a escribir en un texto (también dentro de un grupo o curvo). */
  editText(id: string): boolean {
    if (this.readOnly || this.disposed) return false;
    const page = this.context?.page;
    const model = page ? findObject(page.objects, id) : undefined;
    if (!page || model?.type !== 'text' || isLockedInTree(page.objects, id)) return false;
    const node = this.nodes.get(id);
    if (node) {
      if (isArcText(node)) {
        this.callbacks.onEditCurvedText(id);
        return true;
      }
      if (!isTextNode(node)) return false;
      if (this.editing === node) return true;
      this.finishTextEditing();
      this.quietly(() => {
        this.canvas._discardActiveObject();
        this.canvas._setActiveObject(node);
      });
      this.callbacks.onSelection([id]);
      this.startEditing(node);
      this.canvas.requestRenderAll();
      return true;
    }
    // Hijo de un grupo: se edita en una copia encima, como con el doble clic.
    for (const group of this.nodes.values()) {
      const child = childNode(group, id);
      if (child) {
        this.finishTextEditing();
        this.enterChildText(child);
        return true;
      }
    }
    return false;
  }

  // ---- Lienzo del video: solo lo activo en el cabezal (mejora, bloque 4) ----

  private timeFilter: number | null = null;

  setTimeFilter(time: number | null): void {
    const next = time === null ? null : Math.max(0, time);
    if (next === this.timeFilter) return;
    this.timeFilter = next;
    this.applyTimeFilter();
  }

  /** Marca en el lienzo lo que no está en el cabezal: no se dibuja ni se puede tocar. */
  private applyTimeFilter(): void {
    const time = this.timeFilter;
    const page = this.context?.page;
    const inactive = new Set<FabricObject>();
    if (time !== null && page) {
      const duration = pageDuration(page);
      for (const model of page.objects) {
        const start = model.animation?.start ?? 0;
        const end = model.animation?.end ?? duration;
        // El final de la página cuenta como dentro (el último fotograma se ve).
        const active = time >= start && (time < end || (time >= duration && end >= duration));
        const node = this.nodes.get(model.id);
        if (!active && node) inactive.add(node);
      }
    }
    this.canvas.inactive = inactive;
    this.canvas.requestRenderAll();
  }

  measureText(model: TextObject): { width: number; height: number; lineWidth: number } {
    return measureTextBox(model);
  }

  isEditingText(): boolean {
    return this.editing !== null;
  }

  isInteracting(): boolean {
    return this.interacting;
  }

  // ---- Modos y ayudas ----

  setReadOnly(readOnly: boolean): void {
    if (this.readOnly === readOnly) return;
    this.readOnly = readOnly;
    this.finishTextEditing();
    this.canvas.selection = !readOnly;
    this.quietly(() => this.canvas._discardActiveObject());
    const context = this.convertContext;
    for (const [id, model] of this.models) {
      const node = this.nodes.get(id);
      if (node) updateNode(node, model, context);
    }
    this.canvas.requestRenderAll();
  }

  setHelpers(helpers: HelperOptions): void {
    this.helpers = helpers;
    this.canvas.gridSize = helpers.grid ? helpers.gridSize : null;
    this.canvas.requestRenderAll();
  }

  /** Solo repinta las ayudas: no toca el modelo, la selección ni el texto en edición. */
  setColors(colors: StageColors): void {
    setPalette(colors);
    const { canvas } = this;
    canvas.selectionColor = colors.selectionWash;
    canvas.selectionBorderColor = colors.accent;
    for (const node of this.nodes.values()) paintEditingAids(node);
    const active = canvas.getActiveObject();
    if (active) paintEditingAids(active);
    canvas.requestRenderAll();
  }

  setPanMode(enabled: boolean): void {
    if (this.panMode === enabled) return;
    this.panMode = enabled;
    const { canvas } = this;
    canvas.skipTargetFind = enabled;
    canvas.selection = !enabled && !this.readOnly;
    canvas.defaultCursor = enabled ? 'grab' : 'default';
    canvas.upperCanvasEl.style.cursor = canvas.defaultCursor;
  }

  // ---- Vista ----

  private applyViewport(viewport: Viewport, fitted: boolean): void {
    this.viewport = viewport;
    this.fitted = fitted;
    this.canvas.setViewportTransform([viewport.zoom, 0, 0, viewport.zoom, viewport.panX, viewport.panY]);
    this.canvas.requestRenderAll();
    if (this.viewportFrame) return;
    this.viewportFrame = requestAnimationFrame(() => {
      this.viewportFrame = 0;
      this.callbacks.onViewport(this.viewport);
    });
  }

  private get pageSize(): { width: number; height: number } {
    return { width: this.context?.width ?? 1, height: this.context?.height ?? 1 };
  }

  fit(): void {
    const { width, height } = this.viewport;
    const padding = Math.min(width, height) < NARROW_VIEW ? FIT_PADDING_NARROW : FIT_PADDING;
    this.applyViewport(fitViewport(this.pageSize, { width, height }, padding), true);
  }

  setZoom(zoom: number): void {
    const { width, height } = this.viewport;
    this.applyViewport(centeredViewport(this.pageSize, { width, height }, zoom), false);
  }

  zoomStep(direction: 1 | -1): void {
    const { width, height, zoom } = this.viewport;
    this.applyViewport(zoomAt(this.viewport, stepZoom(zoom, direction), { x: width / 2, y: height / 2 }), false);
  }

  private onResize(): void {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (width === 0 || height === 0) return;
    if (width === this.viewport.width && height === this.viewport.height) return;
    this.canvas.setDimensions({ width, height });
    const view = { ...this.viewport, width, height };
    this.viewport = view;
    if (this.fitted) this.fit();
    else this.applyViewport(view, false);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.finishTextEditing();
    window.clearTimeout(this.textTimer);
    if (this.liveFrame) cancelAnimationFrame(this.liveFrame);
    if (this.viewportFrame) cancelAnimationFrame(this.viewportFrame);
    this.resizeObserver.disconnect();
    this.detachGestures();
    this.images.dispose();
    this.videos.dispose();
    this.nodes.clear();
    this.models.clear();
    // Al liberarse, Fabric devuelve el <canvas> original al contenedor: hay que retirarlo.
    const element = this.canvas.lowerCanvasEl;
    void this.canvas.dispose();
    element.remove();
  }
}

export function createEngine(host: HTMLElement, callbacks: EngineCallbacks): EditorEngine {
  return new CanvasEngine(host, callbacks);
}
