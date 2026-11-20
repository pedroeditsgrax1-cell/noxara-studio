// Aplica el ajuste inteligente durante un gesto. Prepara las referencias una vez al
// empezar: mover un objeto no debe recorrer el documento en cada píxel.
import type { FabricObject, TOriginX, TOriginY, Transform } from 'fabric';
import { normalizeAngle, objectBounds, unionBounds, type Bounds } from '../core/document/bounds';
import type { DocumentObject, Page } from '../core/document/model';
import { buildTargets, snapMove, snapResize, snapScale, type ResizeEdges, type SnapLine, type SnapTargets } from './snap';
import type { HelperOptions } from './types';

const THRESHOLD_PIXELS = 6;

export interface SnapSessionInput {
  page: Page;
  size: { width: number; height: number };
  selected: readonly DocumentObject[];
  helpers: HelperOptions;
  target: FabricObject;
}

function resizeEdges(corner: string): ResizeEdges {
  const last = corner[corner.length - 1];
  const first = corner[0];
  const x = last === 'l' ? 'left' : last === 'r' ? 'right' : null;
  const vertical = first === 'm' ? last : first;
  const y = vertical === 't' ? 'top' : vertical === 'b' ? 'bottom' : null;
  return { x, y };
}

function opposite<T>(origin: T): T | 'left' | 'right' | 'top' | 'bottom' {
  if (origin === 'left') return 'right';
  if (origin === 'right') return 'left';
  if (origin === 'top') return 'bottom';
  if (origin === 'bottom') return 'top';
  return origin;
}

export class SnapSession {
  private readonly targets: SnapTargets;
  private readonly startBox: Bounds | null;
  private readonly startLeft: number;
  private readonly startTop: number;

  constructor({ page, size, selected, helpers, target }: SnapSessionInput) {
    const chosen = new Set(selected.map((object) => object.id));
    const others = page.objects
      .filter((object) => object.visible && !chosen.has(object.id))
      .map((object) => objectBounds(object));
    this.targets = buildTargets({
      page: size,
      others,
      guides: helpers.guides ? page.guides : [],
      gridSize: helpers.grid ? helpers.gridSize : null,
    });
    this.startBox = unionBounds(selected.map((object) => objectBounds(object)));
    this.startLeft = target.left;
    this.startTop = target.top;
  }

  /** Corrige la posición del objeto arrastrado y devuelve las líneas que hay que ver. */
  move(target: FabricObject, zoom: number): SnapLine[] {
    if (!this.startBox) return [];
    const shiftX = target.left - this.startLeft;
    const shiftY = target.top - this.startTop;
    const box = {
      left: this.startBox.left + shiftX,
      right: this.startBox.right + shiftX,
      top: this.startBox.top + shiftY,
      bottom: this.startBox.bottom + shiftY,
    };
    const result = snapMove(box, this.targets, THRESHOLD_PIXELS / zoom);
    if (result.dx !== 0 || result.dy !== 0) {
      target.set({ left: target.left + result.dx, top: target.top + result.dy });
      target.setCoords();
    }
    return result.lines;
  }

  /** Objeto girado: el asa viaja en línea recta desde el punto opuesto. */
  private resizeRotated(target: FabricObject, transform: Transform, zoom: number): SnapLine[] {
    const originX = transform.originX as TOriginX;
    const originY = transform.originY as TOriginY;
    const anchor = target.getPointByOrigin(originX, originY);
    const handle = target.getPointByOrigin(opposite(originX) as TOriginX, opposite(originY) as TOriginY);
    const { factor, lines } = snapScale(anchor, handle, this.targets, THRESHOLD_PIXELS / zoom);
    if (factor === 1) return lines;
    const { x, y } = resizeEdges(transform.corner);
    target.set({ scaleX: x ? target.scaleX * factor : target.scaleX, scaleY: y ? target.scaleY * factor : target.scaleY });
    target.setPositionByOrigin(anchor, originX, originY);
    target.setCoords();
    return lines;
  }

  /** Corrige un redimensionado con el borde opuesto quieto. */
  resize(target: FabricObject, transform: Transform, zoom: number): SnapLine[] {
    if (Math.abs(normalizeAngle(target.angle)) > 0.01) return this.resizeRotated(target, transform, zoom);
    const width = target.width * target.scaleX;
    const height = target.height * target.scaleY;
    const box = {
      left: target.left - width / 2,
      right: target.left + width / 2,
      top: target.top - height / 2,
      bottom: target.top + height / 2,
    };
    const edges = resizeEdges(transform.corner);
    const result = snapResize(box, edges, this.targets, THRESHOLD_PIXELS / zoom);
    if (result.dx === 0 && result.dy === 0) return result.lines;

    const nextWidth = width + (edges.x === 'left' ? -result.dx : result.dx);
    const nextHeight = height + (edges.y === 'top' ? -result.dy : result.dy);
    let scaleX = nextWidth / target.width;
    let scaleY = nextHeight / target.height;
    if (edges.x && edges.y) {
      // Asa de esquina: proporcional, manda la corrección más pequeña que exista.
      const useX = result.dx !== 0 && (result.dy === 0 || Math.abs(result.dx) <= Math.abs(result.dy));
      const factor = useX ? nextWidth / width : nextHeight / height;
      scaleX = target.scaleX * factor;
      scaleY = target.scaleY * factor;
    }
    if (scaleX <= 0 || scaleY <= 0) return [];
    const originX = transform.originX as TOriginX;
    const originY = transform.originY as TOriginY;
    const anchor = target.getPointByOrigin(originX, originY);
    target.set({ scaleX, scaleY });
    target.setPositionByOrigin(anchor, originX, originY);
    target.setCoords();
    return result.lines;
  }
}
