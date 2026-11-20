// Fuentes de juguete: solo la estructura, suficiente para las comprobaciones sin navegador.

interface FontOptions {
  name?: string;
  fsType?: number;
  otf?: boolean;
  /** Tabla que se deja fuera a propósito. */
  skip?: string;
}

function nameTable(name: string): Uint8Array {
  const utf16 = new Uint8Array(name.length * 2);
  const text = new DataView(utf16.buffer);
  [...name].forEach((char, index) => text.setUint16(index * 2, char.charCodeAt(0)));
  const table = new Uint8Array(6 + 12 + utf16.length);
  const view = new DataView(table.buffer);
  view.setUint16(2, 1);
  view.setUint16(4, 18);
  view.setUint16(6, 3);
  view.setUint16(8, 1);
  view.setUint16(10, 0x409);
  view.setUint16(12, 4);
  view.setUint16(14, utf16.length);
  view.setUint16(16, 0);
  table.set(utf16, 18);
  return table;
}

function headTable(): Uint8Array {
  const table = new Uint8Array(54);
  new DataView(table.buffer).setUint32(12, 0x5f0f3cf5);
  return table;
}

function os2Table(fsType: number): Uint8Array {
  const table = new Uint8Array(78);
  new DataView(table.buffer).setUint16(8, fsType);
  return table;
}

export function makeFont({ name = 'Prueba', fsType = 0, otf = false, skip }: FontOptions = {}): Uint8Array {
  const tables: [string, Uint8Array][] = (
    [
      ['OS/2', os2Table(fsType)],
      [otf ? 'CFF ' : 'glyf', new Uint8Array(16)],
      ['cmap', new Uint8Array(16)],
      ['head', headTable()],
      ['name', nameTable(name)],
    ] as [string, Uint8Array][]
  ).filter(([tag]) => tag !== skip);
  const header = 12 + tables.length * 16;
  const size = tables.reduce((sum, [, table]) => sum + table.length, header);
  const font = new Uint8Array(size);
  const view = new DataView(font.buffer);
  view.setUint32(0, otf ? 0x4f54544f : 0x00010000);
  view.setUint16(4, tables.length);
  let offset = header;
  tables.forEach(([tag, table], index) => {
    const record = 12 + index * 16;
    [...tag].forEach((char, position) => view.setUint8(record + position, char.charCodeAt(0)));
    view.setUint32(record + 8, offset);
    view.setUint32(record + 12, table.length);
    font.set(table, offset);
    offset += table.length;
  });
  return font;
}

/** Cabecera de WOFF o WOFF2 con una tabla vacía en cada entrada que hace falta. */
export function makeWoffHeader(signature: 'wOFF' | 'wOF2', size: number, declared = size): Uint8Array {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  [...signature].forEach((char, index) => view.setUint8(index, char.charCodeAt(0)));
  view.setUint32(8, declared);
  if (signature === 'wOF2') {
    view.setUint16(12, 1);
    return bytes;
  }
  const tags = ['cmap', 'glyf', 'head'];
  view.setUint16(12, tags.length);
  tags.forEach((tag, index) => {
    const record = 44 + index * 20;
    [...tag].forEach((char, position) => view.setUint8(record + position, char.charCodeAt(0)));
    view.setUint32(record + 4, 110);
    view.setUint32(record + 8, 8);
    view.setUint32(record + 12, 8);
  });
  return bytes;
}
