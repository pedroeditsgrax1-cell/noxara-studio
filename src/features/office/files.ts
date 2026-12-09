// Archivos de Oficina en la pantalla de inicio (versión 1.2.3): lista, crear, abrir y descargar.
import type { NavigateFunction } from 'react-router-dom';
import { create } from 'zustand';
import { paths } from '../../app/paths';
import { emptyWorkbook, parseInput, type Workbook } from '../../core/office/sheet/model';
import { calculate } from '../../core/office/sheet/calc';
import { parseTsv } from '../../core/office/sheet/ops';
import { NoxaraError } from '../../core/errors';
import { toastError, toastErrorText } from '../../state/toasts';
import { createOfficeFile, deleteOfficeFile, listOfficeFiles } from '../../storage/office';
import type { OfficeFile } from '../../storage/types';
import { downloadBlob } from '../../ui/download';

export const useOfficeFiles = create<{ files: OfficeFile[]; status: 'idle' | 'loading' | 'ready' }>(() => ({ files: [], status: 'idle' }));

export async function refreshOfficeFiles(): Promise<void> {
  useOfficeFiles.setState((state) => ({ status: state.status === 'ready' ? 'ready' : 'loading' }));
  try {
    const files = await listOfficeFiles();
    useOfficeFiles.setState({ files, status: 'ready' });
  } catch (error) {
    useOfficeFiles.setState({ status: 'ready' });
    toastError(error);
  }
}

export const MIME: Record<OfficeFile['kind'], string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export function officePath(file: Pick<OfficeFile, 'id' | 'kind'>): string {
  return file.kind === 'xlsx' ? paths.sheet(file.id) : paths.doc(file.id);
}

async function workbookBytes(workbook: Workbook): Promise<ArrayBuffer> {
  const { writeXlsx } = await import('./xlsx');
  const bytes = await writeXlsx(workbook, calculate(workbook));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function newSpreadsheet(navigate: NavigateFunction): Promise<void> {
  try {
    const file = await createOfficeFile('Libro sin título', 'xlsx', await workbookBytes(emptyWorkbook()));
    void refreshOfficeFiles();
    navigate(paths.sheet(file.id));
  } catch (error) {
    toastError(error);
  }
}

/** Nombre sin la extensión. */
function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').trim() || 'Archivo';
}

/** Abre un archivo de la computadora: .xlsx o .csv como hoja; .docx como documento; .pptx como presentación. */
export async function importOfficeFile(file: File, navigate: NavigateFunction): Promise<void> {
  const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? '';
  try {
    if (extension === 'xlsx' || extension === 'xlsm') {
      const bytes = await file.arrayBuffer();
      // Se lee una vez para comprobar que es un Excel de verdad antes de guardarlo.
      const { readXlsx } = await import('./xlsx');
      await readXlsx(bytes);
      const saved = await createOfficeFile(baseName(file.name), 'xlsx', bytes);
      void refreshOfficeFiles();
      navigate(paths.sheet(saved.id));
      return;
    }
    if (extension === 'csv' || extension === 'tsv' || extension === 'txt') {
      const text = await file.text();
      const workbook = emptyWorkbook();
      const sheet = workbook.sheets[0]!;
      const rows = extension === 'csv' ? parseCsv(text) : parseTsv(text);
      rows.forEach((line, row) => line.forEach((raw, col) => {
        const input = parseInput(raw);
        if (input.value !== null || input.formula) sheet.cells[`${columnLetters(col)}${row + 1}`] = { value: input.value, ...(input.formula ? { formula: input.formula } : {}) };
      }));
      const saved = await createOfficeFile(baseName(file.name), 'xlsx', await workbookBytes(workbook));
      void refreshOfficeFiles();
      navigate(paths.sheet(saved.id));
      return;
    }
    if (extension === 'docx') {
      const saved = await createOfficeFile(baseName(file.name), 'docx', await file.arrayBuffer());
      void refreshOfficeFiles();
      navigate(paths.doc(saved.id));
      return;
    }
    if (extension === 'pptx') {
      const { importPptx } = await import('./pptx');
      await importPptx(file, navigate);
      return;
    }
    toastErrorText('Ese tipo de archivo no se puede abrir aquí. Usa .xlsx, .csv, .docx o .pptx.');
  } catch (error) {
    toastError(error instanceof NoxaraError ? error : new NoxaraError('office-unreadable'));
  }
}

function columnLetters(index: number): string {
  let name = '';
  let n = index + 1;
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

/** CSV con comillas; separa por coma o, si no hay comas, por punto y coma. */
export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const separator = !firstLine.includes(',') && firstLine.includes(';') ? ';' : ',';
  return parseTsv(text.replace(/\t/g, ' ').split('\n').map((line) => splitCsvLine(line, separator).join('\t')).join('\n'));
}

function splitCsvLine(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]!;
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) {
      cells.push(cell);
      cell = '';
    } else cell += char;
  }
  cells.push(cell.replace(/\r$/, ''));
  return cells;
}

export function downloadOfficeFile(file: OfficeFile): void {
  downloadBlob(new Blob([file.bytes], { type: MIME[file.kind] }), `${file.name}.${file.kind}`);
}

export async function removeOfficeFile(id: string): Promise<void> {
  try {
    await deleteOfficeFile(id);
    await refreshOfficeFiles();
  } catch (error) {
    toastError(error);
  }
}

export async function newDocument(navigate: NavigateFunction): Promise<void> {
  try {
    const { emptyDocx } = await import('./docx');
    const file = await createOfficeFile('Documento sin título', 'docx', await emptyDocx());
    void refreshOfficeFiles();
    navigate(paths.doc(file.id));
  } catch (error) {
    toastError(error);
  }
}
