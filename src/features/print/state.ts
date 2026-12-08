// ¿Está abierto «Imprimir varias por hoja»? (versión 1.2.2). Aparte del diálogo para que este se
// descargue solo al abrirlo.
import { create } from 'zustand';

export const usePrintSheet = create<{ open: boolean }>(() => ({ open: false }));
export const openPrintSheet = () => usePrintSheet.setState({ open: true });
