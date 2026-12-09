// Colores recientes (versión 1.2.2): los últimos que usaste, para ponerlos con un toque.
// Se guardan en este navegador; si el almacenamiento falla, solo duran la sesión.
import { create } from 'zustand';

export const MAX_RECENT_COLORS = 12;
const STORAGE_KEY = 'noxara:colores-recientes';
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

/** Pone el color al frente, sin repetirlo y sin pasar del máximo. */
export function pushRecent(list: readonly string[], color: string, max = MAX_RECENT_COLORS): string[] {
  if (!HEX.test(color)) return [...list];
  const clean = color.toUpperCase();
  return [clean, ...list.filter((entry) => entry !== clean)].slice(0, max);
}

function load(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === 'string' && HEX.test(entry)).slice(0, MAX_RECENT_COLORS) : [];
  } catch {
    return [];
  }
}

export const useRecentColors = create<{ colors: string[] }>(() => ({ colors: typeof window === 'undefined' ? [] : load() }));

let pending: { color: string; timer: ReturnType<typeof setTimeout> } | null = null;

/** Recuerda un color. Mientras se arrastra en el selector llegan muchos: solo cuenta el último. */
export function rememberColor(color: string): void {
  if (pending) clearTimeout(pending.timer);
  pending = {
    color,
    timer: setTimeout(() => {
      pending = null;
      const colors = pushRecent(useRecentColors.getState().colors, color);
      useRecentColors.setState({ colors });
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(colors));
      } catch {
        // Sin almacenamiento: quedan en memoria.
      }
    }, 700),
  };
}

/** Cuentagotas del sistema (Chrome, Edge y la app de escritorio). Toma un color de cualquier parte de la pantalla. */
export function eyeDropperAvailable(): boolean {
  return typeof window !== 'undefined' && 'EyeDropper' in window;
}

export async function pickScreenColor(): Promise<string | null> {
  if (!eyeDropperAvailable()) return null;
  try {
    const Dropper = (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    const { sRGBHex } = await new Dropper().open();
    const hex = sRGBHex.startsWith('#') ? sRGBHex : rgbToHex(sRGBHex);
    return hex ? hex.toUpperCase() : null;
  } catch {
    // La persona canceló con Esc.
    return null;
  }
}

function rgbToHex(value: string): string | null {
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(value);
  if (!match) return null;
  return `#${match.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
}
