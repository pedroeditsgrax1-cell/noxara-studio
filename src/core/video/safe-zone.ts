// Zonas seguras de los formatos verticales (mejora, bloque 4). Puro. En historias y videos
// verticales, las apps de redes sociales tapan una franja arriba (nombre de la cuenta), una abajo
// (texto, botones y la barra de escribir) y una columna a la derecha (botones de reaccionar). Lo
// importante (textos y subtítulos) debe quedar dentro del resto. Medidas propias, aproximadas y
// prudentes, en fracciones de la página.

export interface SafeInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Fracciones de la página que suelen quedar tapadas en un formato vertical. */
export const VERTICAL_INSETS: SafeInsets = { top: 0.13, bottom: 0.2, left: 0.05, right: 0.12 };

/** Proporciones (ancho / alto) que cuentan como vertical de historia o video: de 9:16 a 3:5. */
const MIN_RATIO = 0.5;
const MAX_RATIO = 0.6;

export function hasSafeZone(page: { width: number; height: number }): boolean {
  const ratio = page.width / page.height;
  return ratio >= MIN_RATIO && ratio <= MAX_RATIO;
}

export interface SafeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** La zona segura en píxeles de la página, o `null` si el formato no la necesita. */
export function safeZone(page: { width: number; height: number }): SafeRect | null {
  if (!hasSafeZone(page)) return null;
  return {
    left: Math.round(page.width * VERTICAL_INSETS.left),
    top: Math.round(page.height * VERTICAL_INSETS.top),
    right: Math.round(page.width * (1 - VERTICAL_INSETS.right)),
    bottom: Math.round(page.height * (1 - VERTICAL_INSETS.bottom)),
  };
}

/** ¿Una caja queda entera dentro de la zona segura? (Sin zona, siempre.) */
export function insideSafeZone(box: { x: number; y: number; width: number; height: number }, page: { width: number; height: number }): boolean {
  const zone = safeZone(page);
  if (!zone) return true;
  return box.x >= zone.left - 0.5 && box.y >= zone.top - 0.5 && box.x + box.width <= zone.right + 0.5 && box.y + box.height <= zone.bottom + 0.5;
}
