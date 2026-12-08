// ¿Está abierto «Crear en lote»? (versión 1.2.2). Aparte del diálogo para descargarlo al abrirlo.
import { create } from 'zustand';

export const useBulk = create<{ open: boolean }>(() => ({ open: false }));
export const openBulk = () => useBulk.setState({ open: true });
