import { describe, expect, it } from 'vitest';
import { androidUpdateNeeded, androidVersion, installedAndroidShell } from './android';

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

  it('lee la versión de Android del navegador', () => {
    expect(androidVersion('Mozilla/5.0 (Linux; Android 7.1.2; Moto G5) Chrome/119')).toBe(7);
    expect(androidVersion('Mozilla/5.0 (Linux; Android 14) Chrome/131')).toBe(14);
    expect(androidVersion('Mozilla/5.0 (Windows NT 10.0)')).toBeNull();
  });

  it('no avisa en Android 6 y 7, donde la APK nueva no se instala', () => {
    expect(androidUpdateNeeded('Mozilla/5.0 (Linux; Android 7.1.2) Chrome/119 NoxaraShell/1', 2)).toBe(false);
    expect(androidUpdateNeeded('Mozilla/5.0 (Linux; Android 6.0.1) Chrome/106', 2)).toBe(false);
    expect(androidUpdateNeeded('Mozilla/5.0 (Linux; Android 8.0.0) Chrome/119 NoxaraShell/1', 2)).toBe(true);
  });
});
