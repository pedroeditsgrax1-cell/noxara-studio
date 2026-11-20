// La selección en curso de «Eliminar objetos»: el mapa en grises, su historial por trazo y
// los verbos que la cambian. No es React: la capa de la vista y el panel la comparten.
import type { GrayImage } from '../../core/photo/pipeline';
import { fullRect, SelectionHistory } from '../../core/retouch/history';
import {
  featherSelection,
  fillPolygon,
  fillRect,
  growSelection,
  isEmptySelection,
  paintDabs,
  selectionFor,
  unionRect,
  type Dab,
  type PixelRect,
  type SelectionOp,
} from '../../core/retouch/selection';
import { useRetouch } from './store';

type Listener = (dirty: PixelRect | null) => void;

class SelectionSession {
  image: GrayImage | null = null;
  private aspect = 0;
  private readonly history = new SelectionHistory();
  private stroke: PixelRect | null = null;
  private listeners = new Set<Listener>();

  /** Prepara una selección vacía con la proporción de la foto (si cambió, empieza de cero). */
  ensure(aspect: number): GrayImage {
    if (!this.image || Math.abs(this.aspect - aspect) > 1e-6) {
      this.image = selectionFor(aspect);
      this.aspect = aspect;
      this.history.clear();
      this.publish(null);
    }
    return this.image;
  }

  reset(): void {
    this.image = null;
    this.aspect = 0;
    this.history.clear();
    this.stroke = null;
    this.publish(null);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private publish(dirty: PixelRect | null): void {
    const image = this.image;
    useRetouch.setState((state) => ({
      version: state.version + 1,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
      empty: image ? isEmptySelection(image) : true,
    }));
    for (const listener of this.listeners) listener(dirty);
  }

  // Trazos del pincel: un paso de historial por trazo, de pulsar a soltar.
  beginStroke(): void {
    if (!this.image) return;
    this.history.begin(this.image);
    this.stroke = null;
  }

  paint(dabs: readonly Dab[], hardness: number, op: SelectionOp): void {
    if (!this.image) return;
    const dirty = paintDabs(this.image, dabs, hardness, op);
    this.stroke = unionRect(this.stroke, dirty);
    // Durante el trazo solo se repinta lo tocado; el resto del estado se publica al soltar.
    for (const listener of this.listeners) listener(dirty);
  }

  endStroke(): void {
    if (!this.image) return;
    this.history.commit(this.image, this.stroke);
    const dirty = this.stroke;
    this.stroke = null;
    this.publish(dirty);
  }

  /** Cualquier cambio de una vez (polígono, rectángulo, bordes) es un paso. */
  private step(change: (image: GrayImage) => PixelRect | null): void {
    if (!this.image) return;
    this.history.begin(this.image);
    const dirty = change(this.image);
    this.history.commit(this.image, dirty);
    this.publish(dirty);
  }

  polygon(points: readonly { x: number; y: number }[], op: SelectionOp): void {
    this.step((image) => fillPolygon(image, points, op));
  }

  rect(x0: number, y0: number, x1: number, y1: number, op: SelectionOp): void {
    this.step((image) => fillRect(image, x0, y0, x1, y1, op));
  }

  /** Agranda (+) o encoge (−) en píxeles de la selección. */
  grow(amount: number): void {
    this.step((image) => {
      growSelection(image, amount);
      return fullRect(image);
    });
  }

  feather(radius: number): void {
    this.step((image) => {
      featherSelection(image, radius);
      return fullRect(image);
    });
  }

  clear(): void {
    this.step((image) => {
      image.data.fill(0);
      return fullRect(image);
    });
  }

  undo(): boolean {
    if (!this.image) return false;
    const dirty = this.history.undo(this.image);
    if (!dirty) return false;
    this.publish(dirty);
    return true;
  }

  redo(): boolean {
    if (!this.image) return false;
    const dirty = this.history.redo(this.image);
    if (!dirty) return false;
    this.publish(dirty);
    return true;
  }

  /** Tras aceptar un resultado, la selección vuelve a empezar (y su historial también). */
  restart(): void {
    if (!this.image) return;
    this.image.data.fill(0);
    this.history.clear();
    this.publish(fullRect(this.image));
  }

  get hasHistory(): boolean {
    return this.history.canUndo || this.history.canRedo;
  }

  /** Copia para enviar a un Worker (la original sigue aquí). */
  snapshot(): GrayImage | null {
    return this.image ? { width: this.image.width, height: this.image.height, data: this.image.data.slice() } : null;
  }
}

export const retouchSelection = new SelectionSession();

/**
 * Deshacer y rehacer del teclado mientras se elimina un objeto: si la selección tiene pasos,
 * actúan sobre ella; si no, sobre el documento (por ejemplo, para quitar lo ya aceptado).
 */
export function selectionHandlesStep(kind: 'undo' | 'redo'): boolean {
  const state = useRetouch.getState();
  if (state.phase !== 'select') return false;
  return kind === 'undo' ? retouchSelection.undo() : retouchSelection.redo();
}
