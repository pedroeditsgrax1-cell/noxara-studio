// ¿Está abierto el diálogo del código QR? (versión 1.2.2). Aparte para descargarlo solo al abrirlo.
import { create } from 'zustand';

export const useQr = create<{ open: boolean }>(() => ({ open: false }));
export const openQr = () => useQr.setState({ open: true });
