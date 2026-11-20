// Tarea larga en curso (por ejemplo, exportar con fotos editadas): avance y cancelación.
import { create } from 'zustand';

export interface TaskState {
  /** Texto con el avance, o `null` si no hay tarea. */
  label: string | null;
  cancelLabel: string;
  cancel: (() => void) | null;
}

export const useTask = create<TaskState>(() => ({ label: null, cancelLabel: '', cancel: null }));

export function showTask(label: string, cancelLabel: string, cancel: () => void): void {
  useTask.setState({ label, cancelLabel, cancel });
}

export function updateTask(label: string): void {
  if (useTask.getState().label !== null) useTask.setState({ label });
}

export function endTask(): void {
  useTask.setState({ label: null, cancel: null });
}
