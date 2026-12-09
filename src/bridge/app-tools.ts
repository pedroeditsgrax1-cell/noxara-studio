// Herramientas que Noxara le presta al conector de IA (versión 1.2.3). El conector las pide al
// conectarse: así, cuando Noxara se actualiza con herramientas nuevas, no hace falta volver a
// instalar el conector. Cada una dice qué método del puente la atiende.
import { calculate, shownValue } from '../core/office/sheet/calc';
import { displayValue } from '../core/office/sheet/format';
import { address, emptyWorkbook, parseAddress, parseInput, usedSize, type Workbook } from '../core/office/sheet/model';
import { BridgeError } from './doc-ops';
import { createOfficeFile, getOfficeFile, listOfficeFiles, saveOfficeFile } from '../storage/office';

export interface AppTool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  /** Método del puente que la atiende. */
  metodo: string;
  /** Milisegundos máximos de espera. */
  espera?: number;
}

type Params = Record<string, unknown>;

const fileProp = { type: 'string', description: 'Id del archivo (de noxara_listar_oficina).' };

export const APP_TOOLS: readonly AppTool[] = [
  {
    name: 'noxara_listar_oficina',
    title: 'Listar archivos de Oficina',
    description: 'Lista las hojas de cálculo (Excel) y documentos (Word) guardados en el modo Oficina de Noxara.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    metodo: 'listar_oficina',
  },
  {
    name: 'noxara_crear_hoja',
    title: 'Crear hoja de cálculo',
    description:
      'Crea una hoja de cálculo (.xlsx) en el modo Oficina. «filas» es una lista de filas; cada celda es texto, número o una fórmula que empieza con = (en español o inglés: =SUMA(B2:B9), =SI(C2>100,"caro","ok")). La primera fila suele ser el encabezado.',
    inputSchema: {
      type: 'object',
      properties: {
        nombre: { type: 'string', description: 'Nombre del archivo.' },
        filas: { type: 'array', items: { type: 'array', items: { type: ['string', 'number', 'boolean', 'null'] } } },
        hoja: { type: 'string', description: 'Nombre de la hoja (por omisión «Hoja1»).' },
      },
      required: ['nombre', 'filas'],
    },
    metodo: 'crear_hoja',
    espera: 60000,
  },
  {
    name: 'noxara_leer_hoja',
    title: 'Leer hoja de cálculo',
    description: 'Devuelve lo que se ve en cada hoja de un archivo de Excel (con los resultados de las fórmulas) y las fórmulas que tiene.',
    inputSchema: { type: 'object', properties: { archivo: fileProp }, required: ['archivo'] },
    annotations: { readOnlyHint: true },
    metodo: 'leer_hoja',
    espera: 60000,
  },
  {
    name: 'noxara_escribir_celdas',
    title: 'Escribir celdas',
    description:
      'Escribe celdas en una hoja de cálculo existente. «celdas» es un objeto { "A1": "Total", "B5": "=SUMA(B2:B4)", "C2": 25 }. Un valor vacío borra la celda.',
    inputSchema: {
      type: 'object',
      properties: {
        archivo: fileProp,
        hoja: { type: 'string', description: 'Nombre de la hoja (por omisión, la primera).' },
        celdas: { type: 'object', additionalProperties: { type: ['string', 'number', 'boolean', 'null'] } },
      },
      required: ['archivo', 'celdas'],
    },
    metodo: 'escribir_celdas',
    espera: 60000,
  },
  {
    name: 'noxara_crear_documento',
    title: 'Crear documento de Word',
    description:
      'Crea un documento (.docx) en el modo Oficina. «contenido» es HTML sencillo: <h1>, <h2>, <p>, <b>, <i>, <u>, <ul>/<ol> con <li>, <table> con <tr>/<td>. Se ve en una hoja carta.',
    inputSchema: {
      type: 'object',
      properties: { nombre: { type: 'string' }, contenido: { type: 'string', description: 'HTML del documento.' } },
      required: ['nombre', 'contenido'],
    },
    metodo: 'crear_documento',
    espera: 60000,
  },
];

async function readBook(id: string): Promise<{ book: Workbook; name: string }> {
  const file = await getOfficeFile(id).catch(() => null);
  if (!file || file.kind !== 'xlsx') throw new BridgeError('No hay una hoja de cálculo con ese id. Usa noxara_listar_oficina.');
  const { readXlsx } = await import('../features/office/xlsx');
  return { book: await readXlsx(file.bytes), name: file.name };
}

async function bytesOf(book: Workbook): Promise<ArrayBuffer> {
  const { writeXlsx } = await import('../features/office/xlsx');
  const bytes = await writeXlsx(book, calculate(book));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function cellFrom(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' || typeof value === 'boolean') return { value };
  const input = parseInput(String(value));
  return { value: input.value, ...(input.formula !== undefined ? { formula: input.formula } : {}) };
}

/** Métodos del puente para las herramientas de arriba. */
export const APP_TOOL_METHODS: Record<string, (params: Params) => Promise<unknown>> = {
  async herramientas() {
    return APP_TOOLS;
  },

  async listar_oficina() {
    const files = await listOfficeFiles();
    return files.map((file) => ({ id: file.id, nombre: file.name, tipo: file.kind === 'xlsx' ? 'Excel' : 'Word', editado: new Date(file.updatedAt).toISOString() }));
  },

  async crear_hoja(params) {
    const name = String(params.nombre ?? '').trim() || 'Libro';
    const rows = Array.isArray(params.filas) ? (params.filas as unknown[]) : [];
    const book = emptyWorkbook();
    const sheet = book.sheets[0]!;
    if (typeof params.hoja === 'string' && params.hoja.trim()) sheet.name = params.hoja.trim().slice(0, 31);
    rows.forEach((row, r) => {
      if (!Array.isArray(row)) return;
      row.forEach((value, c) => {
        const cell = cellFrom(value);
        if (cell) sheet.cells[address(r, c)] = r === 0 && rows.length > 1 && typeof cell.value === 'string' && cell.formula === undefined ? { ...cell, style: { bold: true } } : cell;
      });
    });
    const file = await createOfficeFile(name, 'xlsx', await bytesOf(book));
    const { refreshOfficeFiles } = await import('../features/office/files');
    void refreshOfficeFiles();
    return { id: file.id, nombre: file.name, celdas: Object.keys(sheet.cells).length };
  },

  async leer_hoja(params) {
    const { book, name } = await readBook(String(params.archivo ?? ''));
    const results = calculate(book);
    return {
      nombre: name,
      hojas: book.sheets.map((sheet) => {
        const size = usedSize(sheet);
        const filas: string[][] = [];
        for (let row = 0; row < Math.min(size.rows, 500); row += 1) {
          const line: string[] = [];
          for (let col = 0; col < Math.min(size.cols, 50); col += 1) {
            const key = address(row, col);
            line.push(displayValue(shownValue(sheet, key, results), sheet.cells[key]?.style));
          }
          filas.push(line);
        }
        const formulas = Object.fromEntries(Object.entries(sheet.cells).filter(([, cell]) => cell.formula !== undefined).map(([key, cell]) => [key, `=${cell.formula}`]));
        return { nombre: sheet.name, filas, formulas };
      }),
    };
  },

  async escribir_celdas(params) {
    const id = String(params.archivo ?? '');
    const { book } = await readBook(id);
    const wanted = typeof params.hoja === 'string' ? params.hoja.toLowerCase() : null;
    const sheet = wanted ? book.sheets.find((item) => item.name.toLowerCase() === wanted) : book.sheets[0];
    if (!sheet) throw new BridgeError(`No hay una hoja llamada «${String(params.hoja)}».`);
    const cells = (params.celdas && typeof params.celdas === 'object' ? params.celdas : {}) as Record<string, unknown>;
    let written = 0;
    for (const [key, value] of Object.entries(cells)) {
      const at = parseAddress(key);
      if (!at) throw new BridgeError(`«${key}» no es una celda (usa por ejemplo A1 o C12).`);
      const real = address(at.row, at.col);
      const cell = cellFrom(value);
      const style = sheet.cells[real]?.style;
      if (cell) sheet.cells[real] = { ...cell, ...(style ? { style } : {}) };
      else delete sheet.cells[real];
      written += 1;
    }
    await saveOfficeFile(id, await bytesOf(book));
    return { escritas: written, hoja: sheet.name };
  },

  async crear_documento(params) {
    const name = String(params.nombre ?? '').trim() || 'Documento';
    const { cleanHtml, htmlToDocx } = await import('../features/office/docx');
    const html = cleanHtml(String(params.contenido ?? '<p></p>'));
    const file = await createOfficeFile(name, 'docx', await htmlToDocx(html));
    const { refreshOfficeFiles } = await import('../features/office/files');
    void refreshOfficeFiles();
    return { id: file.id, nombre: file.name };
  },
};
