// Tamaños predefinidos. Los nombres visibles están en i18n, bajo `sizes`.
import type { DesignKind } from './model';
import { DPI_PRINT, DPI_SCREEN, toPixels, type Unit } from './units';

export interface SizePreset {
  id: string;
  kind: DesignKind;
  /** Grupo con el que se muestra en la pantalla de crear. */
  group: 'social' | 'video' | 'slides' | 'print' | 'paper' | 'roblox';
  value: { width: number; height: number; unit: Unit };
  dpi: number;
}

export const SIZE_PRESETS: readonly SizePreset[] = [
  { id: 'square', kind: 'square', group: 'social', value: { width: 1080, height: 1080, unit: 'px' }, dpi: DPI_SCREEN },
  // Mejora, bloque 4: publicación vertical 4:5 y videos vertical y horizontal.
  { id: 'post-portrait', kind: 'post', group: 'social', value: { width: 1080, height: 1350, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'story', kind: 'story', group: 'social', value: { width: 1080, height: 1920, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'social-cover', kind: 'cover', group: 'social', value: { width: 1584, height: 396, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'video-vertical', kind: 'video', group: 'video', value: { width: 1080, height: 1920, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'video-horizontal', kind: 'video', group: 'video', value: { width: 1920, height: 1080, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'youtube-thumb', kind: 'thumbnail', group: 'video', value: { width: 1280, height: 720, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'channel-cover', kind: 'cover', group: 'video', value: { width: 2560, height: 1440, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'slides-16-9', kind: 'presentation', group: 'slides', value: { width: 1920, height: 1080, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'slides-4-3', kind: 'presentation', group: 'slides', value: { width: 1600, height: 1200, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'poster-a3', kind: 'poster', group: 'print', value: { width: 297, height: 420, unit: 'mm' }, dpi: DPI_PRINT },
  { id: 'poster-tabloid', kind: 'poster', group: 'print', value: { width: 11, height: 17, unit: 'in' }, dpi: DPI_PRINT },
  // Versión 1.2.2: hojas que acepta una impresora de casa (las de la HP DeskJet 2130), a 300 ppp.
  { id: 'doc-letter', kind: 'document', group: 'paper', value: { width: 8.5, height: 11, unit: 'in' }, dpi: DPI_PRINT },
  { id: 'doc-a4', kind: 'document', group: 'paper', value: { width: 210, height: 297, unit: 'mm' }, dpi: DPI_PRINT },
  { id: 'doc-oficio', kind: 'document', group: 'paper', value: { width: 8.5, height: 13, unit: 'in' }, dpi: DPI_PRINT },
  { id: 'doc-legal', kind: 'document', group: 'paper', value: { width: 8.5, height: 14, unit: 'in' }, dpi: DPI_PRINT },
  { id: 'doc-statement', kind: 'document', group: 'paper', value: { width: 5.5, height: 8.5, unit: 'in' }, dpi: DPI_PRINT },
  { id: 'doc-executive', kind: 'document', group: 'paper', value: { width: 7.25, height: 10.5, unit: 'in' }, dpi: DPI_PRINT },
  { id: 'doc-a5', kind: 'document', group: 'paper', value: { width: 148, height: 210, unit: 'mm' }, dpi: DPI_PRINT },
  { id: 'doc-a6', kind: 'document', group: 'paper', value: { width: 105, height: 148, unit: 'mm' }, dpi: DPI_PRINT },
  { id: 'doc-b5', kind: 'document', group: 'paper', value: { width: 176, height: 250, unit: 'mm' }, dpi: DPI_PRINT },
  { id: 'photo-4x6', kind: 'document', group: 'paper', value: { width: 4, height: 6, unit: 'in' }, dpi: DPI_PRINT },
  { id: 'photo-5x7', kind: 'document', group: 'paper', value: { width: 5, height: 7, unit: 'in' }, dpi: DPI_PRINT },
  // Versión 1.2.2, etapa 3: formatos de Roblox (tamaños que pide Roblox al subir cada cosa).
  { id: 'roblox-icon', kind: 'square', group: 'roblox', value: { width: 512, height: 512, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'roblox-thumbnail', kind: 'thumbnail', group: 'roblox', value: { width: 1920, height: 1080, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'roblox-badge', kind: 'square', group: 'roblox', value: { width: 512, height: 512, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'roblox-shirt', kind: 'custom', group: 'roblox', value: { width: 585, height: 559, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'roblox-tshirt', kind: 'square', group: 'roblox', value: { width: 512, height: 512, unit: 'px' }, dpi: DPI_SCREEN },
  { id: 'photo-8x10', kind: 'document', group: 'paper', value: { width: 8, height: 10, unit: 'in' }, dpi: DPI_PRINT },
];

/** Formatos destacados en inicio. */
export const HOME_PRESET_IDS = ['square', 'post-portrait', 'story', 'video-vertical', 'video-horizontal', 'youtube-thumb', 'slides-16-9', 'poster-a3', 'doc-letter'] as const;

export function presetPixels(preset: SizePreset): { width: number; height: number } {
  const { width, height, unit } = preset.value;
  return { width: toPixels(width, unit, preset.dpi), height: toPixels(height, unit, preset.dpi) };
}

export function findPreset(id: string): SizePreset | undefined {
  return SIZE_PRESETS.find((preset) => preset.id === id);
}
