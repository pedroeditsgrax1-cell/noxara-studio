// Deshacer y rehacer. Guarda estados inmutables: lo que no cambió se comparte en memoria,
// por eso 200 pasos de un documento grande cuestan poco.

export const HISTORY_LIMIT = 200;
/** Cambios con la misma clave dentro de este tiempo cuentan como un solo paso. */
const COALESCE_MS = 700;

/** Agrupa cambios en un paso. `sticky` no caduca: escribir un texto es un paso aunque haya pausas. */
export interface StepKey {
  id: string;
  sticky?: boolean;
}

export class History<State> {
  private past: State[] = [];
  private future: State[] = [];
  private lastKey: string | null = null;
  private lastAt = 0;
  private readonly limit: number;

  constructor(limit = HISTORY_LIMIT) {
    this.limit = limit;
  }

  /** Anota el estado previo a un cambio. Con clave, un gesto largo es un solo paso. */
  record(previous: State, key: StepKey | null = null, now = Date.now()): void {
    const merged =
      key !== null && key.id === this.lastKey && (key.sticky === true || now - this.lastAt < COALESCE_MS);
    this.lastKey = key?.id ?? null;
    this.lastAt = now;
    this.future = [];
    if (merged) return;
    this.past.push(previous);
    if (this.past.length > this.limit) this.past.shift();
  }

  undo(current: State): State | null {
    const previous = this.past.pop();
    if (previous === undefined) return null;
    this.future.push(current);
    this.lastKey = null;
    return previous;
  }

  redo(current: State): State | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(current);
    this.lastKey = null;
    return next;
  }

  /** Corta la fusión: el próximo cambio abre un paso nuevo aunque repita clave. */
  seal(): void {
    this.lastKey = null;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get size(): number {
    return this.past.length;
  }
}
