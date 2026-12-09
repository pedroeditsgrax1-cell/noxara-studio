import { describe, expect, it } from 'vitest';
import { SIZE_PRESETS } from './document/sizes';
import { APP_MODES, MODE_HOME_PRESETS, MODE_SIZE_GROUPS, MODE_TEMPLATE_CATEGORIES, modeOfProject } from './modes';
import { TEMPLATE_CATEGORIES } from '../i18n/redes.es-MX';

const project = (kind: Parameters<typeof modeOfProject>[0]['kind'], name = 'Diseño', size = { width: 1080, height: 1080 }) => ({ kind, name, ...size });

describe('modos de la app', () => {
  it('cada proyecto viejo cae en su modo', () => {
    expect(modeOfProject(project('video'))).toBe('video');
    expect(modeOfProject(project('thumbnail'))).toBe('video');
    expect(modeOfProject(project('presentation'))).toBe('oficina');
    expect(modeOfProject(project('custom', 'Roblox · Camisa clásica'))).toBe('roblox');
    expect(modeOfProject(project('custom', 'Mi ropa', { width: 585, height: 559 }))).toBe('roblox');
    expect(modeOfProject(project('document', 'Hoja de pines'))).toBe('venta');
  });

  it('el modo elegido al crear manda', () => {
    expect(modeOfProject({ ...project('square'), mode: 'roblox' })).toBe('roblox');
  });

  it('todas las categorías de plantillas y todos los grupos de tamaños tienen modo', () => {
    const categories = new Set(APP_MODES.flatMap((mode) => MODE_TEMPLATE_CATEGORIES[mode]));
    for (const category of TEMPLATE_CATEGORIES) expect(categories.has(category), category).toBe(true);
    const groups = new Set(APP_MODES.flatMap((mode) => MODE_SIZE_GROUPS[mode]));
    for (const preset of SIZE_PRESETS) expect(groups.has(preset.group), preset.id).toBe(true);
  });

  it('los tamaños del inicio existen y son de un grupo del modo', () => {
    for (const mode of APP_MODES) {
      for (const id of MODE_HOME_PRESETS[mode]) {
        const preset = SIZE_PRESETS.find((item) => item.id === id);
        expect(preset, id).toBeDefined();
        expect(MODE_SIZE_GROUPS[mode]).toContain(preset!.group);
      }
    }
  });
});
