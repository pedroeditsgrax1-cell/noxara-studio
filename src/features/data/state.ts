// ¿Está abierto el diálogo de tablas y gráficas? (versión 1.2.2, etapa 3). Aparte para descargarlo solo al abrirlo.
import { create } from 'zustand';

export type DataMode = 'tabla' | 'grafica';

export const useDataDialog = create<{ mode: DataMode | null }>(() => ({ mode: null }));
export const openDataDialog = (mode: DataMode) => useDataDialog.setState({ mode });
