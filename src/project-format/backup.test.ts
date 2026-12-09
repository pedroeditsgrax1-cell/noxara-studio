// Copia de seguridad (versión 1.2.2): lo que se guarda se vuelve a leer igual, y un archivo ajeno se rechaza.
import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { NoxaraError } from '../core/errors';
import { BACKUP_INDEX, backupFileName, buildBackup, readBackup } from './backup';

describe('copia de seguridad', () => {
  it('versión 1.2.3: guarda y lee los pedidos y los ajustes del negocio; una copia vieja trae lista vacía', async () => {
    const bytes = await buildBackup({
      projects: [],
      library: [],
      packProject: async () => new Uint8Array(),
      orders: [{ id: 'o1', client: 'Ana', items: [] }],
      business: { costs: { sheetCost: 3 } },
    });
    const read = readBackup(bytes);
    expect(read.orders).toEqual([{ id: 'o1', client: 'Ana', items: [] }]);
    expect(read.business).toEqual({ costs: { sheetCost: 3 } });
    const old = readBackup(await buildBackup({ projects: [], library: [], packProject: async () => new Uint8Array() }));
    expect(old.orders).toEqual([]);
    expect(old.business).toBeUndefined();
  });

  it('guarda proyectos y Biblioteca y los vuelve a leer', async () => {
    const progress: number[] = [];
    const bytes = await buildBackup({
      projects: [
        { id: 'p1', name: 'Cartas: set 1', favorite: true },
        { id: 'p2', name: 'Stickers', favorite: false },
      ],
      library: [{ name: 'Gato', type: 'image/png', favorite: true, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }) }],
      packProject: async (id) => strToU8(`noxara-${id}`),
      onProgress: (done) => progress.push(done),
    });
    const read = readBackup(bytes);
    expect(read.projects.map((project) => [project.id, project.name, project.favorite])).toEqual([
      ['p1', 'Cartas: set 1', true],
      ['p2', 'Stickers', false],
    ]);
    expect(new TextDecoder().decode(read.projects[0]?.bytes)).toBe('noxara-p1');
    expect(read.library[0]).toMatchObject({ name: 'Gato', type: 'image/png', favorite: true });
    expect([...(read.library[0]?.bytes ?? [])]).toEqual([1, 2, 3]);
    expect(progress).toEqual([1, 2, 3]);
    // El nombre del proyecto no puede salirse de su carpeta dentro del ZIP.
    expect(read.index.proyectos.every((item) => item.archivo.startsWith('proyectos/') && !item.archivo.slice(10).includes('/'))).toBe(true);
  });

  it('rechaza archivos que no son una copia de Noxara', () => {
    expect(() => readBackup(new Uint8Array([1, 2, 3]))).toThrow(NoxaraError);
    expect(() => readBackup(zipSync({ 'otro.txt': strToU8('hola') }))).toThrow(NoxaraError);
    expect(() => readBackup(zipSync({ [BACKUP_INDEX]: strToU8('{"format":"otro"}') }))).toThrow(NoxaraError);
  });

  it('rechaza copias de una versión más nueva', () => {
    const index = { format: 'noxara-respaldo', version: 99, proyectos: [], biblioteca: [] };
    expect(() => readBackup(zipSync({ [BACKUP_INDEX]: strToU8(JSON.stringify(index)) }))).toThrow(/backup-newer/);
  });

  it('nombra el archivo con la fecha', () => {
    expect(backupFileName(new Date(2026, 11, 8))).toBe('Noxara - copia de seguridad 2026-12-08.zip');
  });
});
