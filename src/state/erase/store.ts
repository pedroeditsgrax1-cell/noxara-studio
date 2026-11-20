// Estado del Borrador (mejora, bloque 1). Lo que la persona elige (modo, pincel, tolerancia) se
// conserva entre fotos; lo borrado vive en el documento (`edit.erase`), no aquí.
import { create } from 'zustand';

export type EraseMode = 'manual' | 'auto' | 'smart';
export type AutoKind = 'color' | 'background';

export interface EraseState {
  mode: EraseMode;
  /** Pincel de recuperar en vez de borrar (manual y semiautomático). */
  restore: boolean;
  /** Diámetro en % del lado mayor de la foto que se ve. */
  size: number;
  /** De 0 (borde muy suave) a 100 (borde duro). */
  hardness: number;
  /** Con lápiz, la presión cambia el tamaño. */
  pressure: boolean;
  /** Distancia de color de 0 a 100 (automático por color y semiautomático). */
  tolerance: number;
  contiguous: boolean;
  autoKind: AutoKind;
  /** Guardando un paso o calculando una zona. */
  busy: 'saving' | 'working' | null;
  /** Línea de estado del panel. */
  notice: string | null;
}

export const INITIAL_ERASE_STATE: EraseState = {
  mode: 'manual',
  restore: false,
  size: 8,
  hardness: 70,
  pressure: true,
  tolerance: 18,
  contiguous: true,
  autoKind: 'color',
  busy: null,
  notice: null,
};

export const useErase = create<EraseState>(() => INITIAL_ERASE_STATE);

export function setErase(patch: Partial<EraseState>): void {
  useErase.setState(patch);
}
