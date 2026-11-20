// Autoguardado con espera. Nunca hay dos guardados a la vez, nunca guarda durante un gesto
// y un fallo se reintenta sin tocar lo editado. El resultado se informa tal cual ocurrió.

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error' | 'conflict';

export type SaveOutcome = 'saved' | 'conflict';

export interface AutosaverOptions {
  delayMs?: number;
  /** Primera espera tras un fallo; se duplica hasta `maxRetryMs`. */
  retryMs?: number;
  maxRetryMs?: number;
  save: (seq: number) => Promise<SaveOutcome>;
  /** Verdadero durante un gesto: se espera a que termine. */
  isBlocked: () => boolean;
  onStatus: (status: SaveStatus, error: unknown) => void;
}

const DEFAULT_DELAY_MS = 800;
const BLOCKED_RECHECK_MS = 150;
const DEFAULT_RETRY_MS = 2000;
const DEFAULT_MAX_RETRY_MS = 30000;

export class Autosaver {
  private readonly options: AutosaverOptions;
  private readonly delayMs: number;
  private seq = 0;
  private savedSeq = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private retryDelay: number;
  private paused = false;
  private closed = false;

  constructor(options: AutosaverOptions) {
    this.options = options;
    this.delayMs = options.delayMs ?? DEFAULT_DELAY_MS;
    this.retryDelay = options.retryMs ?? DEFAULT_RETRY_MS;
  }

  /** Número del último cambio: sirve para saber qué cubre cada guardado. */
  get currentSeq(): number {
    return this.seq;
  }

  get isDirty(): boolean {
    return this.seq !== this.savedSeq;
  }

  /** Hubo un cambio: reinicia la espera. */
  markDirty(): number {
    this.seq += 1;
    if (!this.paused) this.options.onStatus('pending', null);
    this.schedule(this.delayMs);
    return this.seq;
  }

  /** Da por guardado lo actual: se usa al cargar otra versión desde la base. */
  markClean(): void {
    this.savedSeq = this.seq;
    this.clearTimer();
    this.paused = false;
    this.options.onStatus('saved', null);
  }

  /** Reanuda tras resolver un conflicto. */
  resume(): void {
    this.paused = false;
    if (this.isDirty) this.schedule(0);
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(delay: number): void {
    if (this.closed || this.paused) return;
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.options.isBlocked()) {
        this.schedule(BLOCKED_RECHECK_MS);
        return;
      }
      void this.run();
    }, delay);
  }

  private run(): Promise<void> {
    if (!this.running) {
      this.running = this.saveLoop().finally(() => {
        this.running = null;
      });
    }
    return this.running;
  }

  private async saveLoop(): Promise<void> {
    while (this.isDirty && !this.paused) {
      const seq = this.seq;
      this.options.onStatus('saving', null);
      try {
        const outcome = await this.options.save(seq);
        if (outcome === 'conflict') {
          this.paused = true;
          this.options.onStatus('conflict', null);
          return;
        }
        this.savedSeq = seq;
        this.retryDelay = this.options.retryMs ?? DEFAULT_RETRY_MS;
      } catch (error) {
        this.options.onStatus('error', error);
        this.schedule(this.retryDelay);
        this.retryDelay = Math.min(this.retryDelay * 2, this.options.maxRetryMs ?? DEFAULT_MAX_RETRY_MS);
        return;
      }
    }
    if (!this.isDirty) this.options.onStatus('saved', null);
  }

  /** Guarda ya, aunque haya un gesto: cambiar de pestaña o cerrar no pueden esperar. */
  async flush(): Promise<void> {
    this.clearTimer();
    if (this.running) await this.running;
    if (this.isDirty && !this.paused) await this.run();
  }

  /** Intenta de nuevo cuando la persona lo pide. */
  retry(): void {
    this.retryDelay = this.options.retryMs ?? DEFAULT_RETRY_MS;
    this.schedule(0);
  }

  close(): void {
    this.closed = true;
    this.clearTimer();
  }
}
