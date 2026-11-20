import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProject, getDocument, listProjects } from '../storage/projects';
import { DEFAULT_SETTINGS, loadSettings, saveSetting } from '../storage/settings';
import { makeDocument } from '../test/helpers';
import { BOOT_KEY, applyTheme, readBootThemeId } from '../theme/apply';
import { getTheme, tokenVariable } from '../theme/themes';
import { useEditor } from './editor/store';
import { chooseTheme, useSettings } from './settings';

function fakeStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

const blockedStorage = {
  getItem: () => {
    throw new DOMException('bloqueado', 'SecurityError');
  },
  setItem: () => {
    throw new DOMException('bloqueado', 'SecurityError');
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  useSettings.setState(DEFAULT_SETTINGS);
});

describe('preferencia de tema', () => {
  it('empieza en NOXARA', async () => {
    expect((await loadSettings()).theme).toBe('noxara');
  });

  it('se guarda en IndexedDB y se recupera', async () => {
    await chooseTheme('papel');
    expect(useSettings.getState().theme).toBe('papel');
    expect((await loadSettings()).theme).toBe('papel');
  });

  it('un id desconocido en IndexedDB cae en NOXARA', async () => {
    await saveSetting('theme', 'inventado' as never);
    expect((await loadSettings()).theme).toBe('noxara');
  });

  it('no pierde las demás preferencias', async () => {
    await saveSetting('defaultUnit', 'cm');
    await chooseTheme('rosa');
    expect((await loadSettings()).defaultUnit).toBe('cm');
  });
});

describe('copia de arranque', () => {
  it('se lee la copia válida', () => {
    vi.stubGlobal('localStorage', fakeStorage({ [BOOT_KEY]: JSON.stringify({ id: 'menta', ground: '#F4FBF7', kind: 'light' }) }));
    expect(readBootThemeId()).toBe('menta');
  });

  it.each([
    ['vacía', null],
    ['sin formato', 'cielo'],
    ['con id desconocido', '{"id":"inventado"}'],
    ['con un tipo raro', '[1,2]'],
  ])('cae en NOXARA si está %s', (_name, value) => {
    vi.stubGlobal('localStorage', fakeStorage(value === null ? {} : { [BOOT_KEY]: value }));
    expect(readBootThemeId()).toBe('noxara');
  });

  it('cae en NOXARA si localStorage está bloqueado', () => {
    vi.stubGlobal('localStorage', blockedStorage);
    expect(readBootThemeId()).toBe('noxara');
  });
});

describe('aplicar un tema', () => {
  function fakeDocument() {
    const properties = new Map<string, string>();
    const style = { setProperty: (name: string, value: string) => void properties.set(name, value), colorScheme: '', backgroundColor: '' };
    const meta = { setAttribute: vi.fn() };
    return {
      properties,
      style,
      meta,
      document: { documentElement: { style, dataset: {} as Record<string, string> }, querySelector: () => meta },
    };
  }

  it('escribe todos los tokens, el esquema y la copia', () => {
    const fake = fakeDocument();
    const storage = fakeStorage();
    vi.stubGlobal('document', fake.document);
    vi.stubGlobal('localStorage', storage);
    const theme = getTheme('cielo');
    applyTheme(theme);
    for (const [token, value] of Object.entries(theme.tokens)) expect(fake.properties.get(tokenVariable(token))).toBe(value);
    expect(fake.document.documentElement.dataset.theme).toBe('cielo');
    expect(fake.style.colorScheme).toBe('light');
    expect(fake.style.backgroundColor).toBe(theme.tokens.ground);
    expect(fake.meta.setAttribute).toHaveBeenCalledWith('content', theme.tokens.ground);
    expect(JSON.parse(storage.getItem(BOOT_KEY) ?? '')).toEqual({ id: 'cielo', ground: theme.tokens.ground, kind: 'light' });
  });

  it('funciona aunque localStorage esté bloqueado', () => {
    vi.stubGlobal('document', fakeDocument().document);
    vi.stubGlobal('localStorage', blockedStorage);
    expect(() => applyTheme(getTheme('rosa'))).not.toThrow();
  });
});

describe('aislamiento del tema', () => {
  beforeEach(() => {
    useEditor.setState(useEditor.getInitialState(), true);
  });

  it('elegir tema no toca proyectos, documentos, miniaturas ni historial', async () => {
    const meta = await createProject(makeDocument('Mi diseño'));
    const documentBefore = await getDocument(meta.id);
    const projectsBefore = await listProjects();
    const editorBefore = useEditor.getState();

    for (const id of ['cielo', 'vino', 'alto-contraste'] as const) await chooseTheme(id);

    expect(await getDocument(meta.id)).toEqual(documentBefore);
    expect(await listProjects()).toEqual(projectsBefore);
    expect(useEditor.getState()).toBe(editorBefore);
  });
});
