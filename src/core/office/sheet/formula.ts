// Fórmulas de la hoja de cálculo (versión 1.2.3). Puro: lee la fórmula, la convierte en un árbol
// y la calcula pidiendo el valor de otras celdas. Acepta los nombres de funciones en español y en
// inglés (SUMA o SUM) y separar los argumentos con coma o punto y coma, como Excel en español.
import { colIndex, parseAddress, type CellValue } from './model';

export type ErrorCode = '#DIV/0!' | '#VALUE!' | '#REF!' | '#NAME?' | '#N/A' | '#NUM!' | '#CICLO!';

export class FormulaError {
  constructor(readonly code: ErrorCode) {}
  toString(): string {
    return this.code;
  }
}

export type Scalar = number | string | boolean | null | FormulaError;
export type Value = Scalar | Scalar[][];

// ---- Lectura (tokens) ----

type Token =
  | { type: 'number'; value: number }
  | { type: 'string'; value: string }
  | { type: 'bool'; value: boolean }
  | { type: 'ref'; sheet: string | null; text: string }
  | { type: 'func'; name: string }
  | { type: 'op'; value: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'sep' };

const REF = /^(?:(?:'((?:[^']|'')+)'|([A-Za-z_][\w.]*))!)?(\$?[A-Za-z]{1,3}\$?\d{1,7}(?::\$?[A-Za-z]{1,3}\$?\d{1,7})?|\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3})/;

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const char = source[i]!;
    if (/\s/.test(char)) {
      i += 1;
      continue;
    }
    if (char === '"') {
      let value = '';
      i += 1;
      while (i < source.length) {
        if (source[i] === '"') {
          if (source[i + 1] === '"') {
            value += '"';
            i += 2;
            continue;
          }
          break;
        }
        value += source[i];
        i += 1;
      }
      if (source[i] !== '"') throw new FormulaError('#VALUE!');
      i += 1;
      tokens.push({ type: 'string', value });
      continue;
    }
    const rest = source.slice(i);
    const number = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(rest);
    if (number) {
      tokens.push({ type: 'number', value: Number(number[0]) });
      i += number[0].length;
      continue;
    }
    const ref = REF.exec(rest);
    if (ref && !/^[\w.(]/.test(rest.slice(ref[0].length))) {
      const sheet = ref[1] !== undefined ? ref[1].replace(/''/g, "'") : (ref[2] ?? null);
      tokens.push({ type: 'ref', sheet, text: ref[3]!.replace(/\$/g, '').toUpperCase() });
      i += ref[0].length;
      continue;
    }
    const name = /^[A-Za-zÁÉÍÓÚÑáéíóúñ_][\wÁÉÍÓÚÑáéíóúñ.]*/.exec(rest);
    if (name) {
      const after = rest.slice(name[0].length).trimStart();
      const upper = name[0].toUpperCase();
      if (after.startsWith('(')) tokens.push({ type: 'func', name: upper });
      else if (upper === 'TRUE' || upper === 'VERDADERO') tokens.push({ type: 'bool', value: true });
      else if (upper === 'FALSE' || upper === 'FALSO') tokens.push({ type: 'bool', value: false });
      else throw new FormulaError('#NAME?');
      i += name[0].length;
      continue;
    }
    const two = rest.slice(0, 2);
    if (two === '<=' || two === '>=' || two === '<>') {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }
    if ('+-*/^&=<>%'.includes(char)) {
      tokens.push({ type: 'op', value: char });
      i += 1;
      continue;
    }
    if (char === '(' || char === ')') {
      tokens.push({ type: 'paren', value: char });
      i += 1;
      continue;
    }
    if (char === ',' || char === ';') {
      tokens.push({ type: 'sep' });
      i += 1;
      continue;
    }
    throw new FormulaError('#VALUE!');
  }
  return tokens;
}

// ---- Árbol ----

export type Node =
  | { type: 'number'; value: number }
  | { type: 'string'; value: string }
  | { type: 'bool'; value: boolean }
  | { type: 'ref'; sheet: string | null; text: string }
  | { type: 'unary'; op: string; arg: Node }
  | { type: 'binary'; op: string; left: Node; right: Node }
  | { type: 'percent'; arg: Node }
  | { type: 'call'; name: string; args: Node[] };

const PRECEDENCE: Record<string, number> = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };

export function parseFormula(source: string): Node {
  const tokens = tokenize(source);
  let position = 0;
  const peek = () => tokens[position];
  const next = () => tokens[position++];

  const primary = (): Node => {
    const token = next();
    if (!token) throw new FormulaError('#VALUE!');
    switch (token.type) {
      case 'number':
        return { type: 'number', value: token.value };
      case 'string':
        return { type: 'string', value: token.value };
      case 'bool':
        return { type: 'bool', value: token.value };
      case 'ref':
        return { type: 'ref', sheet: token.sheet, text: token.text };
      case 'func': {
        const open = next();
        if (open?.type !== 'paren' || open.value !== '(') throw new FormulaError('#VALUE!');
        const args: Node[] = [];
        if (!(peek()?.type === 'paren' && (peek() as { value: string }).value === ')')) {
          for (;;) {
            // Argumento vacío («SI(A1;;2)»): cuenta como vacío.
            if (peek()?.type === 'sep' || (peek()?.type === 'paren' && (peek() as { value: string }).value === ')')) args.push({ type: 'string', value: '' });
            else args.push(expression(0));
            if (peek()?.type === 'sep') {
              next();
              continue;
            }
            break;
          }
        }
        const close = next();
        if (close?.type !== 'paren' || close.value !== ')') throw new FormulaError('#VALUE!');
        return { type: 'call', name: token.name, args };
      }
      case 'paren': {
        if (token.value !== '(') throw new FormulaError('#VALUE!');
        const inner = expression(0);
        const close = next();
        if (close?.type !== 'paren' || close.value !== ')') throw new FormulaError('#VALUE!');
        return inner;
      }
      case 'op':
        if (token.value === '-' || token.value === '+') return { type: 'unary', op: token.value, arg: unaryOperand() };
        throw new FormulaError('#VALUE!');
      default:
        throw new FormulaError('#VALUE!');
    }
  };

  // El signo va antes que la potencia en Excel: -2^2 = 4.
  const unaryOperand = (): Node => postfix(primary());

  const postfix = (node: Node): Node => {
    let current = node;
    while (peek()?.type === 'op' && (peek() as { value: string }).value === '%') {
      next();
      current = { type: 'percent', arg: current };
    }
    return current;
  };

  const expression = (minimum: number): Node => {
    let left = postfix(primary());
    for (;;) {
      const token = peek();
      if (token?.type !== 'op') break;
      const precedence = PRECEDENCE[token.value];
      if (precedence === undefined || precedence < minimum) break;
      next();
      // La potencia agrupa por la izquierda en Excel (2^3^2 = 64).
      const right = expression(precedence + 1);
      left = { type: 'binary', op: token.value, left, right };
    }
    return left;
  };

  const tree = expression(0);
  if (position < tokens.length) throw new FormulaError('#VALUE!');
  return tree;
}

// ---- Cálculo ----

export interface EvalContext {
  /** Valor ya calculado de una celda (de otra hoja si `sheet` no es `null`). */
  cell: (sheet: string | null, row: number, col: number) => Scalar;
  /** Hasta dónde llegan los datos de una hoja (para rangos de columna completa como A:A). */
  size: (sheet: string | null) => { rows: number; cols: number } | null;
  /** Fecha de hoy como número de serie de Excel (para HOY y AHORA; se inyecta para las pruebas). */
  now?: () => number;
}

const isError = (value: unknown): value is FormulaError => value instanceof FormulaError;

function rangeBounds(text: string, size: { rows: number; cols: number }): { top: number; left: number; bottom: number; right: number } | null {
  const [a, b] = text.split(':');
  if (b === undefined) {
    const at = parseAddress(a!);
    return at ? { top: at.row, left: at.col, bottom: at.row, right: at.col } : null;
  }
  if (/^[A-Z]+$/.test(a!) && /^[A-Z]+$/.test(b)) {
    const left = colIndex(a!);
    const right = colIndex(b);
    return { top: 0, left: Math.min(left, right), bottom: Math.max(0, size.rows - 1), right: Math.max(left, right) };
  }
  const start = parseAddress(a!);
  const end = parseAddress(b);
  if (!start || !end) return null;
  return { top: Math.min(start.row, end.row), left: Math.min(start.col, end.col), bottom: Math.max(start.row, end.row), right: Math.max(start.col, end.col) };
}

function evaluateRef(node: { sheet: string | null; text: string }, context: EvalContext): Value {
  const size = context.size(node.sheet);
  if (!size) return new FormulaError('#REF!');
  const bounds = rangeBounds(node.text, size);
  if (!bounds) return new FormulaError('#REF!');
  if (!node.text.includes(':')) return context.cell(node.sheet, bounds.top, bounds.left);
  const rows: Scalar[][] = [];
  for (let row = bounds.top; row <= bounds.bottom; row += 1) {
    const line: Scalar[] = [];
    for (let col = bounds.left; col <= bounds.right; col += 1) line.push(context.cell(node.sheet, row, col));
    rows.push(line);
  }
  return rows;
}

/** Un solo valor: de un rango de una celda, su celda; de un rango más grande, error. */
function scalar(value: Value): Scalar {
  if (!Array.isArray(value)) return value;
  if (value.length === 1 && value[0]!.length === 1) return value[0]![0]!;
  return new FormulaError('#VALUE!');
}

export function toNumber(value: Scalar): number | FormulaError {
  if (isError(value)) return value;
  if (value === null || value === '') return 0;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return value;
  const trimmed = value.trim();
  const number = Number(trimmed.replace(/,/g, ''));
  return trimmed !== '' && Number.isFinite(number) ? number : new FormulaError('#VALUE!');
}

export function toText(value: Scalar): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'VERDADERO' : 'FALSO';
  if (typeof value === 'number') return formatGeneral(value);
  if (isError(value)) return value.code;
  return value;
}

function toBool(value: Scalar): boolean | FormulaError {
  if (isError(value)) return value;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (value === null || value === '') return false;
  const upper = value.toUpperCase();
  if (upper === 'TRUE' || upper === 'VERDADERO') return true;
  if (upper === 'FALSE' || upper === 'FALSO') return false;
  return new FormulaError('#VALUE!');
}

/** Número como lo muestra «General»: sin ceros de sobra y con hasta 10 cifras. */
export function formatGeneral(value: number): string {
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  const fixed = Number(value.toPrecision(10));
  return Math.abs(fixed) >= 1e15 || (Math.abs(fixed) < 1e-9 && fixed !== 0) ? fixed.toExponential(4) : String(fixed);
}

function compare(a: Scalar, b: Scalar): number {
  const rank = (value: Scalar) => (typeof value === 'number' || value === null ? 0 : typeof value === 'string' ? 1 : 2);
  const left = a === null ? (typeof b === 'string' ? '' : 0) : a;
  const right = b === null ? (typeof a === 'string' ? '' : 0) : b;
  if (rank(left) !== rank(right)) return rank(left) - rank(right);
  if (typeof left === 'string' && typeof right === 'string') return left.localeCompare(right, 'es-MX', { sensitivity: 'base' });
  return Number(left) - Number(right);
}

function binary(op: string, a: Scalar, b: Scalar): Scalar {
  if (isError(a)) return a;
  if (isError(b)) return b;
  if (op === '&') return toText(a) + toText(b);
  if (['=', '<>', '<', '>', '<=', '>='].includes(op)) {
    const c = compare(a, b);
    return op === '=' ? c === 0 : op === '<>' ? c !== 0 : op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0;
  }
  const x = toNumber(a);
  const y = toNumber(b);
  if (isError(x)) return x;
  if (isError(y)) return y;
  switch (op) {
    case '+':
      return x + y;
    case '-':
      return x - y;
    case '*':
      return x * y;
    case '/':
      return y === 0 ? new FormulaError('#DIV/0!') : x / y;
    case '^': {
      const result = x ** y;
      return Number.isFinite(result) ? result : new FormulaError('#NUM!');
    }
    default:
      return new FormulaError('#VALUE!');
  }
}

export function evaluate(node: Node, context: EvalContext): Value {
  switch (node.type) {
    case 'number':
    case 'string':
    case 'bool':
      return node.value;
    case 'ref':
      return evaluateRef(node, context);
    case 'unary': {
      const value = toNumber(scalar(evaluate(node.arg, context)));
      return isError(value) ? value : node.op === '-' ? -value : value;
    }
    case 'percent': {
      const value = toNumber(scalar(evaluate(node.arg, context)));
      return isError(value) ? value : value / 100;
    }
    case 'binary':
      return binary(node.op, scalar(evaluate(node.left, context)), scalar(evaluate(node.right, context)));
    case 'call':
      return callFunction(node.name, node.args, context);
  }
}

// ---- Funciones ----

/** Todos los valores de los argumentos, aplanados (los rangos se abren). */
function flatten(args: readonly Node[], context: EvalContext): { values: Scalar[]; fromRange: boolean[] } {
  const values: Scalar[] = [];
  const fromRange: boolean[] = [];
  for (const arg of args) {
    const value = evaluate(arg, context);
    if (Array.isArray(value)) {
      for (const row of value) for (const item of row) {
        values.push(item);
        fromRange.push(true);
      }
    } else {
      values.push(value);
      fromRange.push(arg.type === 'ref');
    }
  }
  return { values, fromRange };
}

/** Números para SUMA, PROMEDIO…: en rangos se ignoran textos y vacíos; escritos directo, cuentan. */
function numbers(args: readonly Node[], context: EvalContext): number[] | FormulaError {
  const { values, fromRange } = flatten(args, context);
  const result: number[] = [];
  for (const [index, value] of values.entries()) {
    if (isError(value)) return value;
    if (fromRange[index]) {
      if (typeof value === 'number') result.push(value);
      continue;
    }
    const number = toNumber(value);
    if (isError(number)) return number;
    result.push(number);
  }
  return result;
}

function matrix(value: Value): Scalar[][] {
  return Array.isArray(value) ? value : [[value]];
}

/** Condición tipo «>10», «<>listo», «pin*»: devuelve una función que dice si un valor cumple. */
export function criterion(rule: Scalar): (value: Scalar) => boolean {
  if (typeof rule === 'number' || typeof rule === 'boolean') return (value) => compare(value, rule) === 0 && typeof value === typeof rule;
  const text = toText(rule);
  const match = /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(text)!;
  const op = match[1] ?? '=';
  const raw = match[2]!;
  const asNumber = raw.trim() !== '' && Number.isFinite(Number(raw)) ? Number(raw) : null;
  const target: Scalar = asNumber ?? raw;
  if (typeof target === 'string' && op === '=' && /[*?]/.test(target)) {
    const pattern = new RegExp(`^${target.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
    return (value) => pattern.test(toText(value));
  }
  return (value) => {
    if (isError(value)) return false;
    if (target === '' && op === '=') return value === null || value === '';
    if (typeof target === 'number' && typeof value !== 'number') return op === '<>';
    const c = compare(value, target);
    return op === '=' ? c === 0 : op === '<>' ? c !== 0 : op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0;
  };
}

const ALIASES: Record<string, string> = {
  SUMA: 'SUM',
  PROMEDIO: 'AVERAGE',
  CONTAR: 'COUNT',
  CONTARA: 'COUNTA',
  'CONTAR.BLANCO': 'COUNTBLANK',
  SI: 'IF',
  'SI.ERROR': 'IFERROR',
  Y: 'AND',
  O: 'OR',
  NO: 'NOT',
  REDONDEAR: 'ROUND',
  'REDONDEAR.MAS': 'ROUNDUP',
  'REDONDEAR.MENOS': 'ROUNDDOWN',
  ENTERO: 'INT',
  RESIDUO: 'MOD',
  POTENCIA: 'POWER',
  RAIZ: 'SQRT',
  'SUMAR.SI': 'SUMIF',
  'CONTAR.SI': 'COUNTIF',
  'PROMEDIO.SI': 'AVERAGEIF',
  'SUMAR.SI.CONJUNTO': 'SUMIFS',
  'CONTAR.SI.CONJUNTO': 'COUNTIFS',
  BUSCARV: 'VLOOKUP',
  BUSCARH: 'HLOOKUP',
  BUSCARX: 'XLOOKUP',
  INDICE: 'INDEX',
  COINCIDIR: 'MATCH',
  CONCATENAR: 'CONCATENATE',
  LARGO: 'LEN',
  MAYUSC: 'UPPER',
  MINUSC: 'LOWER',
  ESPACIOS: 'TRIM',
  IZQUIERDA: 'LEFT',
  DERECHA: 'RIGHT',
  EXTRAE: 'MID',
  TEXTO: 'TEXT',
  VALOR: 'VALUE',
  HOY: 'TODAY',
  AHORA: 'NOW',
  FECHA: 'DATE',
  AÑO: 'YEAR',
  ANO: 'YEAR',
  MES: 'MONTH',
  DIA: 'DAY',
  DÍA: 'DAY',
  PRODUCTO: 'PRODUCT',
  MEDIANA: 'MEDIAN',
  ESBLANCO: 'ISBLANK',
  ESNUMERO: 'ISNUMBER',
  ESNÚMERO: 'ISNUMBER',
};

/** Nombre en inglés (el que se guarda en el .xlsx). */
export function englishName(name: string): string {
  return ALIASES[name.toUpperCase()] ?? name.toUpperCase();
}

/** Nombres que se pueden usar (en español), para la ayuda de la barra de fórmulas. */
export const SPANISH_FUNCTIONS = Object.keys(ALIASES).filter((name) => !['ANO', 'DÍA', 'ESNÚMERO'].includes(name));

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
const DAY = 86_400_000;

/** Fecha → número de serie de Excel (días desde el 30 dic 1899). */
export function dateToSerial(year: number, month: number, day: number): number {
  return Math.round((Date.UTC(year, month - 1, day) - EXCEL_EPOCH) / DAY);
}

export function serialToDate(serial: number): Date {
  return new Date(EXCEL_EPOCH + Math.floor(serial) * DAY);
}

function todaySerial(): number {
  const now = new Date();
  return dateToSerial(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function lookupIndex(list: readonly Scalar[], key: Scalar, exact: boolean): number {
  if (exact) {
    const matches = criterion(typeof key === 'string' ? key : key);
    return list.findIndex((value) => (typeof key === 'string' ? matches(value) : compare(value, key) === 0));
  }
  // Coincidencia aproximada (lista ordenada): el último que no pasa de la clave.
  let found = -1;
  for (const [index, value] of list.entries()) {
    if (value === null || isError(value)) continue;
    if (compare(value, key) <= 0) found = index;
    else break;
  }
  return found;
}

function callFunction(rawName: string, args: readonly Node[], context: EvalContext): Value {
  const name = englishName(rawName);
  const arg = (index: number): Scalar => (args[index] ? scalar(evaluate(args[index]!, context)) : null);
  const num = (index: number): number | FormulaError => toNumber(arg(index));
  const need = (count: number) => {
    if (args.length < count) throw new FormulaError('#VALUE!');
  };
  try {
    switch (name) {
      case 'SUM': {
        const list = numbers(args, context);
        return isError(list) ? list : list.reduce((sum, value) => sum + value, 0);
      }
      case 'PRODUCT': {
        const list = numbers(args, context);
        return isError(list) ? list : list.reduce((total, value) => total * value, 1);
      }
      case 'AVERAGE': {
        const list = numbers(args, context);
        if (isError(list)) return list;
        return list.length === 0 ? new FormulaError('#DIV/0!') : list.reduce((sum, value) => sum + value, 0) / list.length;
      }
      case 'MEDIAN': {
        const list = numbers(args, context);
        if (isError(list)) return list;
        if (list.length === 0) return new FormulaError('#NUM!');
        const sorted = [...list].sort((a, b) => a - b);
        const middle = Math.floor(sorted.length / 2);
        return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
      }
      case 'MIN':
      case 'MAX': {
        const list = numbers(args, context);
        if (isError(list)) return list;
        return list.length === 0 ? 0 : name === 'MIN' ? Math.min(...list) : Math.max(...list);
      }
      case 'COUNT':
        return flatten(args, context).values.filter((value) => typeof value === 'number').length;
      case 'COUNTA':
        return flatten(args, context).values.filter((value) => value !== null && value !== '').length;
      case 'COUNTBLANK':
        return flatten(args, context).values.filter((value) => value === null || value === '').length;
      case 'IF': {
        need(1);
        const test = toBool(arg(0));
        if (isError(test)) return test;
        return test ? (args[1] ? evaluate(args[1], context) : true) : args[2] ? evaluate(args[2], context) : false;
      }
      case 'IFERROR': {
        need(2);
        const value = evaluate(args[0]!, context);
        const single = Array.isArray(value) ? scalar(value) : value;
        return isError(single) ? evaluate(args[1]!, context) : value;
      }
      case 'AND':
      case 'OR': {
        const { values } = flatten(args, context);
        const bools: boolean[] = [];
        for (const value of values) {
          if (value === null || value === '') continue;
          const bool = toBool(value);
          if (isError(bool)) return bool;
          bools.push(bool);
        }
        return name === 'AND' ? bools.every(Boolean) : bools.some(Boolean);
      }
      case 'NOT': {
        const bool = toBool(arg(0));
        return isError(bool) ? bool : !bool;
      }
      case 'ROUND':
      case 'ROUNDUP':
      case 'ROUNDDOWN': {
        const value = num(0);
        const digits = args[1] ? num(1) : 0;
        if (isError(value)) return value;
        if (isError(digits)) return digits;
        const factor = 10 ** Math.trunc(digits);
        const scaled = value * factor;
        const rounded = name === 'ROUND' ? Math.sign(scaled) * Math.round(Math.abs(scaled) + 1e-9) : name === 'ROUNDUP' ? Math.sign(scaled) * Math.ceil(Math.abs(scaled) - 1e-9) : Math.trunc(scaled);
        return rounded / factor;
      }
      case 'ABS':
      case 'INT':
      case 'SQRT': {
        const value = num(0);
        if (isError(value)) return value;
        if (name === 'SQRT') return value < 0 ? new FormulaError('#NUM!') : Math.sqrt(value);
        return name === 'ABS' ? Math.abs(value) : Math.floor(value);
      }
      case 'MOD': {
        const a = num(0);
        const b = num(1);
        if (isError(a)) return a;
        if (isError(b)) return b;
        return b === 0 ? new FormulaError('#DIV/0!') : a - b * Math.floor(a / b);
      }
      case 'POWER':
        return binary('^', arg(0), arg(1));
      case 'PI':
        return Math.PI;
      case 'SUMIF':
      case 'AVERAGEIF':
      case 'COUNTIF': {
        need(2);
        const range = matrix(evaluate(args[0]!, context)).flat();
        const test = criterion(arg(1));
        const sumRange = name !== 'COUNTIF' && args[2] ? matrix(evaluate(args[2], context)).flat() : range;
        const picked = range.map((value, index) => (test(value) ? sumRange[index] : undefined)).filter((value) => value !== undefined);
        if (name === 'COUNTIF') return picked.length;
        const values = picked.filter((value): value is number => typeof value === 'number');
        if (name === 'SUMIF') return values.reduce((sum, value) => sum + value, 0);
        return values.length === 0 ? new FormulaError('#DIV/0!') : values.reduce((sum, value) => sum + value, 0) / values.length;
      }
      case 'SUMIFS':
      case 'COUNTIFS': {
        const offset = name === 'SUMIFS' ? 1 : 0;
        if (args.length < offset + 2 || (args.length - offset) % 2 !== 0) return new FormulaError('#VALUE!');
        const target = name === 'SUMIFS' ? matrix(evaluate(args[0]!, context)).flat() : null;
        const tests: { range: Scalar[]; test: (value: Scalar) => boolean }[] = [];
        for (let index = offset; index < args.length; index += 2) tests.push({ range: matrix(evaluate(args[index]!, context)).flat(), test: criterion(arg(index + 1)) });
        const length = tests[0]!.range.length;
        let total = 0;
        let count = 0;
        for (let index = 0; index < length; index += 1) {
          if (!tests.every(({ range, test }) => test(range[index] ?? null))) continue;
          count += 1;
          const value = target?.[index];
          if (typeof value === 'number') total += value;
        }
        return name === 'SUMIFS' ? total : count;
      }
      case 'VLOOKUP':
      case 'HLOOKUP': {
        need(3);
        const key = arg(0);
        const table = matrix(evaluate(args[1]!, context));
        const which = num(2);
        if (isError(which)) return which;
        const exact = args[3] ? toBool(arg(3)) === false : false;
        const rows = name === 'VLOOKUP' ? table : table[0]!.map((_, col) => table.map((row) => row[col]!));
        const index = lookupIndex(rows.map((row) => row[0] ?? null), key, exact);
        if (index < 0) return new FormulaError('#N/A');
        const result = rows[index]![Math.trunc(which) - 1];
        return result === undefined ? new FormulaError('#REF!') : result;
      }
      case 'XLOOKUP': {
        need(3);
        const key = arg(0);
        const look = matrix(evaluate(args[1]!, context)).flat();
        const back = matrix(evaluate(args[2]!, context)).flat();
        const index = lookupIndex(look, key, true);
        if (index < 0) return args[3] ? evaluate(args[3], context) : new FormulaError('#N/A');
        return back[index] ?? new FormulaError('#REF!');
      }
      case 'MATCH': {
        need(2);
        const list = matrix(evaluate(args[1]!, context)).flat();
        const type = args[2] ? num(2) : 1;
        if (isError(type)) return type;
        const index = lookupIndex(list, arg(0), type === 0);
        return index < 0 ? new FormulaError('#N/A') : index + 1;
      }
      case 'INDEX': {
        need(2);
        const table = matrix(evaluate(args[0]!, context));
        const row = num(1);
        const col = args[2] ? num(2) : 1;
        if (isError(row)) return row;
        if (isError(col)) return col;
        const single = table.length === 1 && !args[2];
        const value = single ? table[0]![Math.trunc(row) - 1] : table[Math.trunc(row) - 1]?.[Math.trunc(col) - 1];
        return value === undefined ? new FormulaError('#REF!') : value;
      }
      case 'CONCAT':
      case 'CONCATENATE': {
        const { values } = flatten(args, context);
        const error = values.find(isError);
        return error ?? values.map(toText).join('');
      }
      case 'LEN':
        return toText(arg(0)).length;
      case 'UPPER':
        return toText(arg(0)).toLocaleUpperCase('es-MX');
      case 'LOWER':
        return toText(arg(0)).toLocaleLowerCase('es-MX');
      case 'TRIM':
        return toText(arg(0)).trim().replace(/ +/g, ' ');
      case 'LEFT':
      case 'RIGHT': {
        const text = toText(arg(0));
        const count = args[1] ? num(1) : 1;
        if (isError(count)) return count;
        return name === 'LEFT' ? text.slice(0, Math.max(0, count)) : text.slice(Math.max(0, text.length - count));
      }
      case 'MID': {
        const text = toText(arg(0));
        const start = num(1);
        const count = num(2);
        if (isError(start)) return start;
        if (isError(count)) return count;
        return text.slice(Math.max(0, start - 1), Math.max(0, start - 1) + Math.max(0, count));
      }
      case 'VALUE': {
        const value = toNumber(arg(0));
        return value;
      }
      case 'TEXT': {
        const value = num(0);
        if (isError(value)) return value;
        const pattern = toText(arg(1));
        const decimals = /0\.(0+)/.exec(pattern)?.[1]?.length ?? 0;
        const grouped = pattern.includes(',');
        const body = value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: grouped });
        return pattern.includes('%') ? `${(value * 100).toFixed(decimals)}%` : pattern.startsWith('$') ? `$${body}` : body;
      }
      case 'TODAY':
        return context.now ? Math.floor(context.now()) : todaySerial();
      case 'NOW': {
        if (context.now) return context.now();
        const now = new Date();
        return todaySerial() + (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 86400;
      }
      case 'DATE': {
        const y = num(0);
        const m = num(1);
        const d = num(2);
        if (isError(y)) return y;
        if (isError(m)) return m;
        if (isError(d)) return d;
        return dateToSerial(y, m, d);
      }
      case 'YEAR':
      case 'MONTH':
      case 'DAY': {
        const serial = num(0);
        if (isError(serial)) return serial;
        const date = serialToDate(serial);
        return name === 'YEAR' ? date.getUTCFullYear() : name === 'MONTH' ? date.getUTCMonth() + 1 : date.getUTCDate();
      }
      case 'ISBLANK': {
        const value = arg(0);
        return value === null;
      }
      case 'ISNUMBER':
        return typeof arg(0) === 'number';
      default:
        return new FormulaError('#NAME?');
    }
  } catch (error) {
    if (error instanceof FormulaError) return error;
    throw error;
  }
}

/** Cambia los nombres en español por los de Excel (para guardar el .xlsx). */
export function toEnglishFormula(source: string): string {
  // Se cambian solo los nombres de función fuera de las comillas.
  return source.replace(/("(?:[^"]|"")*")|([A-Za-zÁÉÍÓÚÑáéíóúñ_][\wÁÉÍÓÚÑáéíóúñ.]*)(\s*\()/g, (_whole, quoted: string | undefined, name: string | undefined, paren: string | undefined) =>
    quoted ? quoted : `${englishName(name!)}${paren}`,
  ).replace(/("(?:[^"]|"")*")|;/g, (_whole, quoted: string | undefined) => quoted ?? ',');
}

/** Para mostrar un valor calculado en la celda o en la barra de estado. */
export function scalarOf(value: Value): Scalar {
  return Array.isArray(value) ? (value[0]?.[0] ?? null) : value;
}

export type { CellValue };
