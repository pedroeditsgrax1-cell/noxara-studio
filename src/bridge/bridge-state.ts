// Estado y preferencias del puente MCP. Ligero a propósito: lo leen el arranque y Configuración.
// Las preferencias viven en este navegador (localStorage), no en los proyectos.
import { create } from 'zustand';

export const DEFAULT_BRIDGE_PORT = 8765;
const ENABLED_KEY = 'noxara.mcp.enabled';
const PORT_KEY = 'noxara.mcp.port';

export type BridgeStatus =
  /** Apagado por la persona. */
  | 'off'
  /** Encendido, buscando el servidor MCP (la app de IA no está abierta o no tiene el conector). */
  | 'waiting'
  | 'connected'
  /** Otra pestaña o ventana de Noxara tomó la conexión. */
  | 'replaced';

export interface BridgeState {
  status: BridgeStatus;
  /** Nombre de la app de IA conectada, si el servidor lo sabe (por ejemplo «Claude»). */
  client: string | null;
}

export const useBridge = create<BridgeState>(() => ({ status: 'off', client: null }));

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento la preferencia dura solo esta sesión.
  }
}

export function bridgeEnabled(): boolean {
  return read(ENABLED_KEY) === '1';
}

export function saveBridgeEnabled(enabled: boolean): void {
  write(ENABLED_KEY, enabled ? '1' : '0');
}

export function bridgePort(): number {
  const value = Number(read(PORT_KEY));
  return Number.isInteger(value) && value >= 1024 && value <= 65535 ? value : DEFAULT_BRIDGE_PORT;
}

export function saveBridgePort(port: number): void {
  write(PORT_KEY, String(port));
}

/**
 * `?ia=on` en la dirección enciende el puente en este navegador y `?ia=off` lo apaga. Sirve para
 * activarlo con un solo enlace. La elección se recuerda y el parámetro se quita de la dirección.
 */
export function readBridgeFlagFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    const flag = url.searchParams.get('ia');
    if (flag !== 'on' && flag !== 'off') return;
    saveBridgeEnabled(flag === 'on');
    url.searchParams.delete('ia');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    // Una dirección rara no impide abrir la app.
  }
}
