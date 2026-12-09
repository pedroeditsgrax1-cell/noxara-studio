// Modos de la app (versión 1.2.3). Al entrar se elige para qué se va a usar NOXARA STUDIO y cada
// modo muestra solo sus proyectos, sus tamaños y sus plantillas. Puro.
import type { DesignKind } from './document/model';
import type { SizePreset } from './document/sizes';

export const APP_MODES = ['venta', 'video', 'oficina', 'roblox'] as const;
export type AppMode = (typeof APP_MODES)[number];

export function isAppMode(value: unknown): value is AppMode {
  return typeof value === 'string' && (APP_MODES as readonly string[]).includes(value);
}

/** Grupos de tamaños («Crear diseño») de cada modo. */
export const MODE_SIZE_GROUPS: Record<AppMode, readonly SizePreset['group'][]> = {
  venta: ['print', 'paper', 'social'],
  video: ['video'],
  oficina: ['slides', 'paper'],
  roblox: ['roblox'],
};

/** Tamaños a la mano en el inicio de cada modo. */
export const MODE_HOME_PRESETS: Record<AppMode, readonly string[]> = {
  venta: ['doc-letter', 'square', 'post-portrait', 'story', 'poster-a3', 'photo-4x6'],
  video: ['video-vertical', 'video-horizontal', 'youtube-thumb', 'channel-cover'],
  oficina: ['slides-16-9', 'slides-4-3', 'doc-letter'],
  roblox: ['roblox-icon', 'roblox-thumbnail', 'roblox-badge', 'roblox-shirt', 'roblox-tshirt'],
};

/** Categorías de plantillas de cada modo. */
export const MODE_TEMPLATE_CATEGORIES: Record<AppMode, readonly string[]> = {
  venta: ['negocio', 'impresos', 'cuadrada', 'vertical', 'historia', 'carrusel', 'anuncio', 'frase'],
  video: ['video-texto', 'portada-video'],
  oficina: ['presentacion'],
  roblox: ['roblox'],
};

const KIND_MODE: Partial<Record<DesignKind, AppMode>> = { video: 'video', thumbnail: 'video', presentation: 'oficina' };

/**
 * Modo de un proyecto: el que se eligió al crearlo o, en proyectos de antes de la 1.2.3, el que
 * corresponde a su tipo (videos y miniaturas a Video, presentaciones a Oficina, lo de Roblox a
 * Roblox y lo demás a Diseño y venta).
 */
export function modeOfProject(project: { mode?: AppMode | null; kind: DesignKind; name: string; width: number; height: number }): AppMode {
  if (project.mode && isAppMode(project.mode)) return project.mode;
  if (/^roblox\b/i.test(project.name) || (project.width === 585 && project.height === 559)) return 'roblox';
  return KIND_MODE[project.kind] ?? 'venta';
}
