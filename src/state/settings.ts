// Preferencias en memoria; se aplican al documento y se guardan en IndexedDB.
import { create } from 'zustand';
import { DEFAULT_SETTINGS, loadSettings, saveSetting, type Settings } from '../storage/settings';
import { applyTheme, readBootThemeId } from '../theme/apply';
import { getTheme, type ThemeId } from '../theme/themes';
import { announceTheme, onThemeAnnounced } from './sync';

export const useSettings = create<Settings>(() => DEFAULT_SETTINGS);

function apply(settings: Settings): void {
  document.documentElement.dataset.reduceMotion = String(settings.reduceMotion);
}

function showTheme(id: ThemeId): void {
  useSettings.setState({ theme: id });
  applyTheme(getTheme(id));
}

/** Versión 1.2.2: el tema guardado en este equipo, para las pantallas de antes de abrir la base. */
export function showBootTheme(): void {
  showTheme(readBootThemeId());
}

export async function startSettings(): Promise<void> {
  // La copia local llega antes que IndexedDB, y sirve aunque IndexedDB falle.
  showTheme(readBootThemeId());
  onThemeAnnounced(showTheme);
  const settings = await loadSettings();
  useSettings.setState(settings);
  apply(settings);
  showTheme(settings.theme);
}

export async function updateSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await saveSetting(key, value);
  useSettings.setState({ [key]: value } as Pick<Settings, K>);
  apply(useSettings.getState());
}

/** Se ve al instante; guardarlo va después y no pasa por el proyecto abierto. */
export async function chooseTheme(id: ThemeId): Promise<void> {
  showTheme(id);
  announceTheme(id);
  await saveSetting('theme', id);
}
