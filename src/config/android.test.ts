import { describe, expect, it } from 'vitest';
import { androidUpdateNeeded, installedAndroidShell } from './android';

describe('actualizar la app de Android', () => {
  it('lee el cascarón instalado; las APK sin marca cuentan como el primero', () => {
    expect(installedAndroidShell('Mozilla/5.0 (Linux; Android 14) Chrome/131 NoxaraAndroid/1.2.4 NoxaraShell/3')).toBe(3);
    expect(installedAndroidShell('Mozilla/5.0 (Linux; Android 14) Chrome/131')).toBe(1);
  });

  it('avisa solo si el cascarón instalado es más viejo que el publicado', () => {
    expect(androidUpdateNeeded('… NoxaraShell/1', 2)).toBe(true);
    expect(androidUpdateNeeded('… NoxaraShell/2', 2)).toBe(false);
    expect(androidUpdateNeeded('sin marca', 1)).toBe(false);
  });
});
