// Deshacer y rehacer de la selección, por trazo. Cada paso guarda solo el rectángulo que
// cambió (antes y después), así cien trazos pequeños no ocupan cien copias de la foto.
import type { GrayImage } from '../photo/pipeline';
import type { PixelRect } from './selection';

interface Step {
  rect: PixelRect;
  before: Uint8Array;
  after: Uint8Array;
}

/** Tope de memoria del historial de la selección. */
const MAX_BYTES = 48 * 1024 * 1024;
const MAX_STEPS = 100;

function copyRect(image: GrayImage, rect: PixelRect): Uint8Array {
  const out = new Uint8Array(rect.width * rect.height);
  for (let y = 0; y < rect.height; y += 1) {
    const start = (rect.y + y) * image.width + rect.x;
    out.set(image.data.subarray(start, start + rect.width), y * rect.width);
  }
  return out;
}

function pasteRect(image: GrayImage, rect: PixelRect, data: Uint8Array): void {
  for (let y = 0; y < rect.height; y += 1) {
    image.data.set(data.subarray(y * rect.width, (y + 1) * rect.width), (rect.y + y) * image.width + rect.x);
  }
}

export class SelectionHistory {
  private undoStack: Step[] = [];
  private redoStack: Step[] = [];
  private pending: GrayImage | null = null;

  /** Antes de un cambio: guarda cómo estaba (una copia que se recorta al cerrar el paso). */
  begin(image: GrayImage): void {
    this.pending = { width: image.width, height: image.height, data: image.data.slice() };
  }

  /** Tras el cambio: cierra el paso con la zona que pudo cambiar. Si no cambió nada, no cuenta. */
  commit(image: GrayImage, rect: PixelRect | null): boolean {
    const pending = this.pending;
    this.pending = null;
    if (!pending || !rect || pending.width !== image.width || pending.height !== image.height) return false;
    const before = copyRect(pending, rect);
    const after = copyRect(image, rect);
    if (after.every((value, index) => value === before[index])) return false;
    this.undoStack.push({ rect, before, after });
    this.redoStack = [];
    this.trim();
    return true;
  }

  private trim(): void {
    let bytes = this.undoStack.reduce((sum, step) => sum + step.before.length * 2, 0);
    while (this.undoStack.length > 1 && (bytes > MAX_BYTES || this.undoStack.length > MAX_STEPS)) {
      const dropped = this.undoStack.shift() as Step;
      bytes -= dropped.before.length * 2;
    }
  }

  undo(image: GrayImage): PixelRect | null {
    const step = this.undoStack.pop();
    if (!step) return null;
    pasteRect(image, step.rect, step.before);
    this.redoStack.push(step);
    return step.rect;
  }

  redo(image: GrayImage): PixelRect | null {
    const step = this.redoStack.pop();
    if (!step) return null;
    pasteRect(image, step.rect, step.after);
    this.undoStack.push(step);
    return step.rect;
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
    this.pending = null;
  }
}

/** Todo el lienzo de la selección: para los ajustes de borde, que cambian cualquier parte. */
export function fullRect(image: GrayImage): PixelRect {
  return { x: 0, y: 0, width: image.width, height: image.height };
}
