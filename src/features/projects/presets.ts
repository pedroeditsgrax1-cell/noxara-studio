// Crear un proyecto a partir de un tamaño predefinido.
import type { NavigateFunction } from 'react-router-dom';
import { createDocument } from '../../core/document/create';
import { presetPixels, type SizePreset } from '../../core/document/sizes';
import { UNITS, type Unit } from '../../core/document/units';
import { fitName } from '../../core/names';
import { t } from '../../i18n/es-MX';
import { formatDecimal, formatSize } from '../../ui/format';
import { createAndOpen } from './actions';

export function presetLabel(preset: SizePreset): string {
  return t.sizes[preset.id] ?? t.kinds[preset.kind];
}

/** Medida con la que se conoce el formato: px en pantalla, física en impresión. */
export function presetDetail(preset: SizePreset): string {
  const { width, height, unit } = preset.value;
  if (unit === 'px') return formatSize(width, height);
  return `${formatDecimal(width)} × ${formatDecimal(height)} ${t.unitShort[unit]}`;
}

/** `name`: el que escribió la persona al crearlo (mejora, bloque 4); vacío, el del formato. */
export function createFromPreset(preset: SizePreset, navigate: NavigateFunction, name = ''): Promise<void> {
  const doc = createDocument(
    {
      name: fitName(name, presetLabel(preset)),
      kind: preset.kind,
      ...presetPixels(preset),
      unit: preset.value.unit,
      dpi: preset.dpi,
    },
    t.projects.firstPage,
  );
  return createAndOpen(doc, navigate, t.create.created);
}

export const UNIT_OPTIONS: readonly { value: Unit; label: string }[] = UNITS.map((unit) => ({
  value: unit,
  label: t.units[unit],
}));
