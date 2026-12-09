// Calcula todas las fórmulas de un libro (versión 1.2.3). Puro. Cada celda se calcula una vez por
// pasada, a pedido, y se detectan las referencias circulares (#CICLO!).
import { evaluate, FormulaError, parseFormula, scalarOf, type Node, type Scalar } from './formula';
import { address, usedSize, type Sheet, type Workbook } from './model';

export type Results = Map<string, Map<string, Scalar>>;

/** Fórmulas ya leídas, para no volver a leerlas en cada cálculo. */
const parsed = new Map<string, Node | FormulaError>();

function tree(formula: string): Node | FormulaError {
  let node = parsed.get(formula);
  if (!node) {
    try {
      node = parseFormula(formula);
    } catch (error) {
      node = error instanceof FormulaError ? error : new FormulaError('#VALUE!');
    }
    if (parsed.size > 5000) parsed.clear();
    parsed.set(formula, node);
  }
  return node;
}

function findSheet(workbook: Workbook, name: string | null, current: Sheet): Sheet | null {
  if (name === null) return current;
  const lower = name.toLowerCase();
  return workbook.sheets.find((sheet) => sheet.name.toLowerCase() === lower) ?? null;
}

/** Resultados de todas las celdas con fórmula, por hoja y dirección. */
export function calculate(workbook: Workbook, now?: () => number): Results {
  const results: Results = new Map(workbook.sheets.map((sheet) => [sheet.id, new Map<string, Scalar>()]));
  const busy = new Set<string>();
  const sizes = new Map(workbook.sheets.map((sheet) => [sheet.id, usedSize(sheet)]));

  const valueOf = (sheet: Sheet, key: string): Scalar => {
    const cell = sheet.cells[key];
    if (!cell) return null;
    if (cell.formula === undefined) return cell.value;
    const done = results.get(sheet.id)!;
    if (done.has(key)) return done.get(key)!;
    const id = `${sheet.id}!${key}`;
    if (busy.has(id)) return new FormulaError('#CICLO!');
    busy.add(id);
    const node = tree(cell.formula);
    const result = node instanceof FormulaError ? node : scalarOf(evaluate(node, contextFor(sheet)));
    busy.delete(id);
    done.set(key, result);
    return result;
  };

  const contextFor = (sheet: Sheet) => ({
    cell: (name: string | null, row: number, col: number) => {
      const target = findSheet(workbook, name, sheet);
      return target ? valueOf(target, address(row, col)) : new FormulaError('#REF!');
    },
    size: (name: string | null) => {
      const target = findSheet(workbook, name, sheet);
      return target ? (sizes.get(target.id) ?? null) : null;
    },
    ...(now ? { now } : {}),
  });

  for (const sheet of workbook.sheets) {
    for (const [key, cell] of Object.entries(sheet.cells)) if (cell.formula !== undefined) valueOf(sheet, key);
  }
  return results;
}

/** Valor que se ve en una celda: el resultado de su fórmula o lo que se escribió. */
export function shownValue(sheet: Sheet, key: string, results: Results): Scalar {
  const cell = sheet.cells[key];
  if (!cell) return null;
  if (cell.formula === undefined) return cell.value;
  return results.get(sheet.id)?.get(key) ?? null;
}
