// Papel de los documentos de Oficina (versión 1.2.3): la hoja de cálculo y el documento de texto
// se ven como en Excel y Word (papel blanco, letra oscura), con cualquier tema de la app. Son el
// documento, no la interfaz.
export const OFFICE_PAPER = {
  paper: '#FFFFFF',
  ink: '#111827',
  grid: '#E2E8F0',
  muted: '#64748B',
  selection: '#7C3AED',
  selectionFill: '#7C3AED1F',
  copied: '#7C3AED',
} as const;

/** Colores rápidos para letra y relleno de celdas (y del texto en Word). */
export const OFFICE_SWATCHES = [
  '#000000', '#FFFFFF', '#7F7F7F', '#C00000', '#FF0000', '#FFC000', '#FFFF00', '#92D050',
  '#00B050', '#00B0F0', '#0070C0', '#002060', '#7030A0', '#0D203D', '#BE913D', '#F5EBDD',
] as const;

/** Colores por omisión al leer un PowerPoint (si la diapositiva no dice otro). */
export const PPTX_DEFAULTS = { ink: '#000000', paper: '#FFFFFF', clear: '#00000000' } as const;
