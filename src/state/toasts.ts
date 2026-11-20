// Avisos breves. Los errores se traducen siempre a un mensaje amable.
import { create } from 'zustand';
import { NoxaraError } from '../core/errors';
import { newId } from '../core/ids';
import { t } from '../i18n/es-MX';

export interface Toast {
  id: string;
  kind: 'success' | 'error';
  message: string;
  action?: { label: string; run: () => void };
}

interface ToastState {
  toasts: Toast[];
  push: (toast: Omit<Toast, 'id'>) => void;
  dismiss: (id: string) => void;
}

const MAX_VISIBLE = 4;

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) =>
    set((state) => ({ toasts: [...state.toasts, { ...toast, id: newId(8) }].slice(-MAX_VISIBLE) })),
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}));

export function errorMessage(error: unknown): string {
  return error instanceof NoxaraError ? t.errors[error.code] : t.unexpectedError;
}

export function toastSuccess(message: string, action?: Toast['action']): void {
  useToasts.getState().push({ kind: 'success', message, action });
}

export function toastError(error: unknown): void {
  useToasts.getState().push({ kind: 'error', message: errorMessage(error) });
}

export function toastErrorText(message: string): void {
  useToasts.getState().push({ kind: 'error', message });
}
