// Conversión del modelo a objetos del lienzo. Es de un solo sentido: lo que hace falta
// para volver al modelo lo lee `read.ts` y lo demás se queda en el modelo, que manda.
import { Ellipse, Gradient, Group, LayoutManager, Rect, Shadow, Textbox, type FabricObject } from 'fabric';
import { assetIdFromRef, type DocumentObject, type GradientPaint, type GroupObject, type ImageObject, type PhotoEdit, type TextObject, type VideoObject } from '../core/document/model';
import { imageKey } from '../core/photo/keys';
import { isFullCrop } from '../core/photo/types';
import { effectiveLook } from '../core/video/look';
import { gradientLine, gradientRadius, vectorView } from '../core/document/vector';
import { ArcText, measureArc } from './arc-text';
import { cornerRadius, gradientStops, modelFrame, strokeProps, textCenter, textStyle } from './geometry';
import { ImageBox } from './image-object';
import type { ImageStore } from './image-store';
import { palette } from './palette';
import { FrameBox, VectorBox } from './vector-object';
import { VideoBox } from './video-store';
import { NoxaraTextbox, boxPaintOf, highlightStyles } from './text-box';

/** Los grupos conservan la caja del modelo: no se recalculan a partir de los hijos. */
class FixedGroupLayout extends LayoutManager {
  override performLayout(): void {}
}

/** Quién pone la imagen de un vídeo: un fotograma quieto (editor, PNG) o el <video> (vídeo). */
export interface VideoProvider {
  attach(node: VideoBox, model: VideoObject): void;
}

export interface ConvertContext {
  images: ImageStore;
  readOnly: boolean;
  /** Pide un redibujado cuando llega una imagen. */
  onImageReady: () => void;
  /** Sin él, un vídeo se ve como hueco (no debería pasar). */
  videos?: VideoProvider;
}

const nodeIds = new WeakMap<FabricObject, string>();

export function nodeId(node: FabricObject): string | undefined {
  return nodeIds.get(node);
}

function placement(model: DocumentObject, offsetX: number, offsetY: number) {
  const frame = modelFrame(model);
  return {
    left: frame.left + offsetX,
    top: frame.top + offsetY,
    angle: frame.angle,
    scaleX: 1,
    scaleY: 1,
    opacity: model.opacity,
    visible: model.visible,
    shadow:
      model.type !== 'group' && model.shadow
        ? new Shadow({ ...model.shadow, affectStroke: true })
        : null,
  };
}

function interaction(model: DocumentObject, readOnly: boolean) {
  const frozen = model.locked || readOnly;
  return {
    selectable: !frozen,
    evented: !frozen,
    hasControls: !frozen,
    lockMovementX: frozen,
    lockMovementY: frozen,
    lockRotation: frozen,
    lockScalingX: frozen,
    lockScalingY: frozen,
    lockSkewingX: true,
    lockSkewingY: true,
    lockScalingFlip: true,
    strokeUniform: true,
  };
}

/** Degradado en píxeles de la caja, con el origen en su esquina: como lo espera Fabric. */
function liveGradient(gradient: GradientPaint, width: number, height: number): Gradient<'linear' | 'radial'> {
  if (gradient.radial) {
    const r = gradientRadius(width, height);
    return new Gradient<'radial'>({
      type: 'radial',
      gradientUnits: 'pixels',
      coords: { x1: width / 2, y1: height / 2, r1: 0, x2: width / 2, y2: height / 2, r2: r },
      colorStops: gradientStops(gradient),
    });
  }
  return new Gradient<'linear'>({
    type: 'linear',
    gradientUnits: 'pixels',
    coords: gradientLine(gradient.angle, width, height),
    colorStops: gradientStops(gradient),
  });
}

/** El texto se coloca después de medirlo, porque su alto real lo decide el lienzo. */
function placeText(node: Textbox, model: TextObject, offsetX: number, offsetY: number): void {
  node.initDimensions();
  const center = textCenter(model, node.height);
  node.set({
    left: center.left + offsetX,
    top: center.top + offsetY,
    fill: model.gradient ? liveGradient(model.gradient, node.width, node.height) : model.color,
  });
}

/**
 * Pide la imagen tal como se pinta (original o editada). Mientras llega la nueva se sigue
 * viendo la anterior, y si llegan dos seguidas solo cuenta la última pedida.
 */
function loadImage(node: ImageBox, src: string | null, edit: PhotoEdit | null | undefined, context: ConvertContext): void {
  const assetId = src ? assetIdFromRef(src) : null;
  if (!src || !assetId) {
    node.preview = null;
    node.wanted = null;
    return;
  }
  const key = imageKey(src, edit);
  if (node.wanted === key) return;
  node.wanted = key;
  void context.images.getFor(src, edit).then((preview) => {
    if (node.wanted !== key || !preview || node.preview === preview) return;
    node.preview = preview;
    markDirty(node);
    context.onImageReady();
  });
}

/** Encuadre (recorte y fondo desenfocado) y, en un video, sus ajustes y croma (mejora, bloque 2). */
function applyClipLook(node: ImageBox, model: ImageObject | VideoObject): void {
  const framing = model.framing ?? null;
  node.crop = framing?.mode === 'crop' && !isFullCrop(framing.crop) ? framing.crop : null;
  node.blurFill = framing?.mode === 'blur';
  node.look = model.type === 'video' ? effectiveLook(model.look) : null;
}

/** Un hijo avisa también a sus grupos, que guardan su propia copia dibujada. */
function markDirty(node: FabricObject): void {
  node.set('dirty', true);
  let parent = node.group;
  while (parent) {
    parent.set('dirty', true);
    parent = parent.group;
  }
}

function applyArcText(node: ArcText, model: TextObject): void {
  node.model = model;
  node.layout = measureArc(model);
  node.set({ width: node.layout.width, height: node.layout.height, strokeWidth: 0, dirty: true });
}

function applyGeometry(node: FabricObject, model: DocumentObject, context: ConvertContext, offsetX: number, offsetY: number): void {
  node.set({ ...placement(model, offsetX, offsetY), ...interaction(model, context.readOnly) });
  switch (model.type) {
    case 'rect': {
      const radius = cornerRadius(model);
      node.set({
        width: model.width,
        height: model.height,
        rx: radius,
        ry: radius,
        fill: model.gradient ? liveGradient(model.gradient, model.width, model.height) : model.fill,
        ...strokeProps(model),
      });
      break;
    }
    case 'ellipse':
      node.set({
        rx: model.width / 2,
        ry: model.height / 2,
        fill: model.gradient ? liveGradient(model.gradient, model.width, model.height) : model.fill,
        ...strokeProps(model),
      });
      break;
    case 'polygon':
    case 'star':
    case 'line':
    case 'vector':
      (node as VectorBox).view = vectorView(model);
      node.set({ width: model.width, height: model.height, strokeWidth: 0, dirty: true });
      break;
    case 'frame': {
      const frame = node as FrameBox;
      frame.shape = model.shape;
      frame.plate = model.fill;
      frame.edge = model.stroke;
      frame.edgeWidth = model.strokeWidth;
      node.set({ width: model.width, height: model.height, fit: model.fit, strokeWidth: 0, dirty: true });
      loadImage(frame, model.src, model.edit, context);
      break;
    }
    case 'text':
      if (node instanceof ArcText) {
        applyArcText(node, model);
      } else {
        // Mejora, bloque 5: palabras resaltadas (estilos de carácter) y caja de fondo.
        node.set({ ...textStyle(model), width: model.width, styles: highlightStyles(model) });
        if (node instanceof NoxaraTextbox) node.boxPaint = boxPaintOf(model);
        placeText(node as Textbox, model, offsetX, offsetY);
      }
      break;
    case 'image': {
      const image = node as ImageBox;
      node.set({ width: model.width, height: model.height, fit: model.fit, dirty: true });
      applyClipLook(image, model);
      loadImage(image, model.src, model.edit, context);
      break;
    }
    case 'video':
      node.set({ width: model.width, height: model.height, fit: model.fit, dirty: true });
      applyClipLook(node as ImageBox, model);
      context.videos?.attach(node as VideoBox, model);
      break;
    case 'group':
      node.set({ width: model.width, height: model.height });
      break;
  }
  node.setCoords();
}

function createGroup(model: GroupObject, context: ConvertContext): Group {
  const children = model.children.map((child) => createChild(child, model, context));
  return new Group(children, {
    width: model.width,
    height: model.height,
    strokeWidth: 0,
    subTargetCheck: false,
    interactive: false,
    // La copia dibujada del grupo cortaría contornos y sombras que salen de su caja.
    objectCaching: false,
    layoutManager: new FixedGroupLayout(),
  });
}

/** Ayudas de edición de un objeto: sus colores no forman parte del diseño. */
export function paintEditingAids(node: FabricObject): void {
  node.borderColor = palette.accent;
  if (node instanceof Textbox) {
    node.cursorColor = palette.accent;
    node.selectionColor = palette.textSelection;
    node.editingBorderColor = palette.textBorder;
  }
}

/** Solo asas de esquina: un escalado desigual deformaría a los hijos girados. */
export const PROPORTIONAL_ONLY = { ml: false, mr: false, mt: false, mb: false };
/** Una línea solo se alarga y se gira: su grosor no depende de la caja. */
const LENGTH_ONLY = { tl: false, tr: false, bl: false, br: false, mt: false, mb: false };

function createEmpty(model: DocumentObject, context: ConvertContext): FabricObject {
  switch (model.type) {
    case 'rect':
      return new Rect();
    case 'ellipse':
      return new Ellipse();
    case 'polygon':
    case 'star':
    case 'vector':
      return new VectorBox();
    case 'line': {
      const node = new VectorBox();
      node.setControlsVisibility(LENGTH_ONLY);
      return node;
    }
    case 'frame':
      return new FrameBox();
    case 'text': {
      if (model.curve !== 0) {
        const node = new ArcText();
        // Letras repartidas en un arco: estirar la caja no tiene un sentido claro.
        node.setControlsVisibility(PROPORTIONAL_ONLY);
        return node;
      }
      const node = new NoxaraTextbox(model.text);
      // Se activa al entrar con doble clic: un clic solo selecciona.
      node.editable = false;
      paintEditingAids(node);
      // El alto de un texto lo dan sus líneas: arriba y abajo no tienen asa.
      node.setControlsVisibility({ mt: false, mb: false });
      return node;
    }
    case 'image':
      return new ImageBox();
    case 'video':
      return new VideoBox();
    case 'group': {
      const node = createGroup(model, context);
      node.setControlsVisibility(PROPORTIONAL_ONLY);
      return node;
    }
  }
}

/** Dentro de un grupo el origen es su centro, y la caja no se dibuja seleccionable. */
function createChild(model: DocumentObject, group: GroupObject, context: ConvertContext): FabricObject {
  const node = createEmpty(model, context);
  applyGeometry(node, model, context, -group.width / 2, -group.height / 2);
  nodeIds.set(node, model.id);
  return node;
}

export function createNode(model: DocumentObject, context: ConvertContext): FabricObject {
  const node = createEmpty(model, context);
  applyGeometry(node, model, context, 0, 0);
  nodeIds.set(node, model.id);
  return node;
}

/** ¿Se puede actualizar el nodo o hay que reconstruirlo? */
export function canUpdateInPlace(previous: DocumentObject, next: DocumentObject): boolean {
  if (previous.type !== next.type) return false;
  if (previous.type === 'text') return (previous.curve === 0) === ((next as TextObject).curve === 0);
  return previous.type !== 'group' || previous.children === (next as GroupObject).children;
}

export function updateNode(node: FabricObject, model: DocumentObject, context: ConvertContext): void {
  applyGeometry(node, model, context, 0, 0);
  node.set('dirty', true);
}

export function isTextNode(node: FabricObject): node is Textbox {
  return node instanceof Textbox;
}

export function isArcText(node: FabricObject): node is ArcText {
  return node instanceof ArcText;
}

export function isGroupNode(node: FabricObject): node is Group {
  return node instanceof Group;
}

/** Medidas que tendrá un texto, sin ponerlo en el lienzo. */
export function measureTextBox(model: TextObject): { width: number; height: number; lineWidth: number } {
  if (model.curve !== 0) {
    const { width, height } = measureArc(model);
    return { width, height, lineWidth: width };
  }
  const node = new Textbox(model.text, textStyleFor(model));
  node.initDimensions();
  return { width: node.width, height: node.height, lineWidth: node.calcTextWidth() };
}

function textStyleFor(model: TextObject) {
  return { ...textStyle(model), width: model.width };
}
