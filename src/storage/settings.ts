// Preferencias de la persona.
import { UNITS, type Unit } from '../core/document/units';
import { DEFAULT_THEME_ID, isThemeId, type ThemeId } from '../theme/themes';
import { runTx } from './db';

/** Ayudas del lienzo. Son una preferencia, no parte del diseño. */
export interface EditorHelpers {
  rulers: boolean;
  /** Mejora, bloque 4: reglas en el celular (menos de 640 px). Ocultas por omisión: quitan sitio. */
  rulersNarrow: boolean;
  guides: boolean;
  grid: boolean;
  gridSize: number;
  snap: boolean;
  /** Guía de zonas seguras en historias y videos verticales. */
  safeZones: boolean;
}

/** Ancho a partir del cual las reglas siguen `rulers` y no `rulersNarrow`. */
export const NARROW_EDITOR = '(max-width: 639px)';

/** ¿Qué preferencia de reglas manda ahora? */
export function rulersKey(): 'rulers' | 'rulersNarrow' {
  return typeof window !== 'undefined' && window.matchMedia(NARROW_EDITOR).matches ? 'rulersNarrow' : 'rulers';
}

export interface Settings {
  defaultUnit: Unit;
  reduceMotion: boolean;
  editorHelpers: EditorHelpers;
  /** Tema de la interfaz. No forma parte de ningún proyecto. */
  theme: ThemeId;
  /** Elementos de la app marcados como favoritos. */
  favoriteElements: string[];
}

export const DEFAULT_HELPERS: EditorHelpers = { rulers: false, rulersNarrow: false, guides: true, grid: false, gridSize: 50, snap: true, safeZones: true };

export const DEFAULT_SETTINGS: Settings = {
  defaultUnit: 'px',
  reduceMotion: false,
  editorHelpers: DEFAULT_HELPERS,
  theme: DEFAULT_THEME_ID,
  favoriteElements: [],
};

function parseHelpers(value: unknown): EditorHelpers {
  if (typeof value !== 'object' || value === null) return DEFAULT_HELPERS;
  const raw = value as Partial<EditorHelpers>;
  const flag = (entry: unknown, fallback: boolean) => (typeof entry === 'boolean' ? entry : fallback);
  const size = raw.gridSize;
  return {
    rulers: flag(raw.rulers, DEFAULT_HELPERS.rulers),
    rulersNarrow: flag(raw.rulersNarrow, DEFAULT_HELPERS.rulersNarrow),
    guides: flag(raw.guides, DEFAULT_HELPERS.guides),
    grid: flag(raw.grid, DEFAULT_HELPERS.grid),
    snap: flag(raw.snap, DEFAULT_HELPERS.snap),
    safeZones: flag(raw.safeZones, DEFAULT_HELPERS.safeZones),
    gridSize: typeof size === 'number' && Number.isFinite(size) && size >= 2 ? size : DEFAULT_HELPERS.gridSize,
  };
}

export async function loadSettings(): Promise<Settings> {
  const records = await runTx(['settings'], 'readonly', (tx) => tx.objectStore('settings').getAll());
  const values = new Map(records.map((record) => [record.key, record.value]));
  const unit = values.get('defaultUnit');
  const motion = values.get('reduceMotion');
  const theme = values.get('theme');
  const favorites = values.get('favoriteElements');
  return {
    defaultUnit: UNITS.includes(unit as Unit) ? (unit as Unit) : DEFAULT_SETTINGS.defaultUnit,
    reduceMotion: typeof motion === 'boolean' ? motion : DEFAULT_SETTINGS.reduceMotion,
    editorHelpers: parseHelpers(values.get('editorHelpers')),
    theme: isThemeId(theme) ? theme : DEFAULT_THEME_ID,
    favoriteElements: Array.isArray(favorites) ? favorites.filter((entry): entry is string => typeof entry === 'string') : [],
  };
}

/** Proyectos donde la persona confirmó tener derechos sobre las fotos que retoca. */
const RIGHTS_KEY = 'retouchRights';
const MAX_RIGHTS = 5000;

export async function hasRetouchRights(projectId: string): Promise<boolean> {
  const record = await runTx(['settings'], 'readonly', (tx) => tx.objectStore('settings').get(RIGHTS_KEY));
  return Array.isArray(record?.value) && record.value.includes(projectId);
}

export async function confirmRetouchRights(projectId: string): Promise<void> {
  await runTx(['settings'], 'readwrite', async (tx) => {
    const store = tx.objectStore('settings');
    const record = await store.get(RIGHTS_KEY);
    const list = Array.isArray(record?.value) ? (record.value as unknown[]).filter((entry): entry is string => typeof entry === 'string') : [];
    if (list.includes(projectId)) return;
    await store.put({ key: RIGHTS_KEY, value: [...list, projectId].slice(-MAX_RIGHTS) });
  });
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await runTx(['settings'], 'readwrite', (tx) => tx.objectStore('settings').put({ key, value }));
}
