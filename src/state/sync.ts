// Avisa a otras pestañas de que los datos o el tema cambiaron.
import { isThemeId, type ThemeId } from '../theme/themes';

const hasChannels = typeof BroadcastChannel !== 'undefined';
const channel = hasChannels ? new BroadcastChannel('noxara-datos') : null;
const themeChannel = hasChannels ? new BroadcastChannel('noxara-tema') : null;

export function announceChange(): void {
  channel?.postMessage('cambio');
}

export function onExternalChange(listener: () => void): () => void {
  if (!channel) return () => undefined;
  channel.addEventListener('message', listener);
  return () => channel.removeEventListener('message', listener);
}

export function announceTheme(id: ThemeId): void {
  themeChannel?.postMessage(id);
}

export function onThemeAnnounced(listener: (id: ThemeId) => void): void {
  themeChannel?.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (isThemeId(event.data)) listener(event.data);
  });
}
