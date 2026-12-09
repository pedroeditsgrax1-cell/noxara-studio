// Colores de tablas y gráficas (versión 1.2.2, etapa 3): contenido del diseño, no de la interfaz.
export const DATA_PALETTES = {
  vivos: ['#7C3AED', '#F59E0B', '#10B981', '#EF4444', '#3B82F6', '#EC4899', '#14B8A6', '#F97316'],
  imperial: ['#0D203D', '#BE913D', '#780D27', '#163D2B', '#BE8B51', '#2E4A7D'],
  pastel: ['#A5B4FC', '#FCD34D', '#6EE7B7', '#FCA5A5', '#93C5FD', '#F9A8D4'],
  grises: ['#111827', '#4B5563', '#9CA3AF', '#D1D5DB', '#6B7280', '#374151'],
} as const;
export type DataPalette = keyof typeof DATA_PALETTES;

/** Letras y líneas según el fondo del diseño (claro u oscuro). */
export const DATA_INK = {
  claro: { text: '#111827', axis: '#9CA3AF', gap: '#FFFFFF', cell: '#FFFFFF', stripe: '#F3F4F6', border: '#D1D5DB' },
  oscuro: { text: '#F9FAFB', axis: '#6B7280', gap: '#0B1020', cell: '#111827', stripe: '#1F2937', border: '#374151' },
} as const;
export type DataInk = keyof typeof DATA_INK;

/** Letra del encabezado de la tabla, que va sobre el primer color de cada paleta. */
export const DATA_HEADER_TEXT: Record<DataPalette, string> = { vivos: '#FFFFFF', imperial: '#F5EBDD', pastel: '#111827', grises: '#FFFFFF' };
