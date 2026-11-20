// Lógica del formulario de tamaño personalizado.
import { MAX_AREA_PX, MAX_SIDE_PX, MIN_SIDE_PX, checkPixelSize, parseDimension, toPixels, type Unit } from '../../core/document/units';
import { t } from '../../i18n/es-MX';
import { formatInt } from '../../ui/format';

export interface CustomSizeResult {
  width: number | null;
  height: number | null;
  error: string | null;
}

function pixels(text: string, unit: Unit, dpi: number): number | null {
  const value = parseDimension(text);
  return value === null || value <= 0 ? null : toPixels(value, unit, dpi);
}

/** Convierte lo escrito a píxeles y explica cualquier problema. */
export function resolveCustomSize(widthText: string, heightText: string, unit: Unit, dpi: number): CustomSizeResult {
  const width = pixels(widthText, unit, dpi);
  const height = pixels(heightText, unit, dpi);
  if (width === null || height === null) return { width, height, error: t.create.invalidNumber };
  const issue = checkPixelSize(width, height);
  if (issue === 'too-small') return { width, height, error: t.create.tooSmall(formatInt(MIN_SIDE_PX)) };
  if (issue === 'too-large') return { width, height, error: t.create.tooLarge(formatInt(MAX_SIDE_PX)) };
  if (issue === 'area-too-large') {
    return { width, height, error: t.create.areaTooLarge(formatInt(MAX_AREA_PX / 1_000_000)) };
  }
  return { width, height, error: null };
}
