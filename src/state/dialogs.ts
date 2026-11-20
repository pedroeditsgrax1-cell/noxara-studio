// Diálogos pedidos desde cualquier parte; cada uno devuelve una promesa con la respuesta.
import { create } from 'zustand';

export interface ConfirmRequest {
  type: 'confirm';
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  resolve: (accepted: boolean) => void;
}

export interface PromptRequest {
  type: 'prompt';
  title: string;
  label: string;
  initial: string;
  confirmLabel: string;
  resolve: (value: string | null) => void;
}

export interface ChoiceRequest {
  type: 'choice';
  title: string;
  label: string;
  options: { value: string; label: string }[];
  initial: string;
  confirmLabel: string;
  resolve: (value: string | null) => void;
}

export interface LinksRequest {
  type: 'links';
  title: string;
  body: string;
  links: { label: string; to: string }[];
  confirmLabel: string;
  resolve: (value: null) => void;
}

export type DialogRequest = ConfirmRequest | PromptRequest | ChoiceRequest | LinksRequest;

interface DialogState {
  request: DialogRequest | null;
  clear: () => void;
}

export const useDialogs = create<DialogState>((set) => ({
  request: null,
  clear: () => set({ request: null }),
}));

function show(request: DialogRequest): void {
  // Si hubiera uno abierto se cancela: nunca queda una promesa sin responder.
  const current = useDialogs.getState().request;
  if (current?.type === 'confirm') current.resolve(false);
  else current?.resolve(null);
  useDialogs.setState({ request });
}

export function askConfirm(options: Omit<ConfirmRequest, 'type' | 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => show({ ...options, type: 'confirm', resolve }));
}

export function askText(options: Omit<PromptRequest, 'type' | 'resolve'>): Promise<string | null> {
  return new Promise((resolve) => show({ ...options, type: 'prompt', resolve }));
}

/** Lista de enlaces con un solo botón para cerrar. */
export function askLinks(options: Omit<LinksRequest, 'type' | 'resolve' | 'confirmLabel'>): Promise<null> {
  return new Promise((resolve) => show({ ...options, type: 'links', confirmLabel: '', resolve }));
}

export function askChoice(options: Omit<ChoiceRequest, 'type' | 'resolve'>): Promise<string | null> {
  return new Promise((resolve) => show({ ...options, type: 'choice', resolve }));
}
