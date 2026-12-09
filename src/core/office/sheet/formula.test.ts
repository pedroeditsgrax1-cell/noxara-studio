import { describe, expect, it } from 'vitest';
import { calculate } from './calc';
import { criterion, dateToSerial, FormulaError, toEnglishFormula } from './formula';
import { colIndex, colName, emptyWorkbook, parseAddress, parseInput, type Workbook } from './model';

function book(cells: Record<string, string | number>, more: Record<string, Record<string, string | number>> = {}): Workbook {
  const workbook = emptyWorkbook();
  const fill = (target: Workbook['sheets'][number], source: Record<string, string | number>) => {
    for (const [key, raw] of Object.entries(source)) target.cells[key] = typeof raw === 'number' ? { value: raw } : parseInput(raw);
  };
  fill(workbook.sheets[0]!, cells);
  for (const [name, source] of Object.entries(more)) {
    const sheet = { ...emptyWorkbook().sheets[0]!, id: name, name };
    fill(sheet, source);
    workbook.sheets.push(sheet);
  }
  return workbook;
}

function result(cells: Record<string, string | number>, key = 'Z1', more = {}) {
  const workbook = book(cells, more);
  const value = calculate(workbook, () => dateToSerial(2026, 12, 8)).get(workbook.sheets[0]!.id)!.get(key);
  return value instanceof FormulaError ? value.code : value;
}

describe('direcciones', () => {
  it('columnas y celdas', () => {
    expect(colName(0)).toBe('A');
    expect(colName(25)).toBe('Z');
    expect(colName(26)).toBe('AA');
    expect(colName(701)).toBe('ZZ');
    expect(colIndex('AA')).toBe(26);
    expect(parseAddress('$B$3')).toEqual({ row: 2, col: 1 });
    expect(parseAddress('hola')).toBeNull();
  });

  it('lo que se escribe a mano', () => {
    expect(parseInput('1,234.5')).toEqual({ value: 1234.5 });
    expect(parseInput('$25')).toEqual({ value: 25 });
    expect(parseInput('15%')).toEqual({ value: 0.15 });
    expect(parseInput('=A1+1')).toEqual({ value: null, formula: 'A1+1' });
    expect(parseInput('Pin 44 mm')).toEqual({ value: 'Pin 44 mm' });
    expect(parseInput('')).toEqual({ value: null });
  });
});

describe('fórmulas', () => {
  it('aritmética con el orden de Excel', () => {
    expect(result({ Z1: '=1+2*3' })).toBe(7);
    expect(result({ Z1: '=(1+2)*3' })).toBe(9);
    expect(result({ Z1: '=-2^2' })).toBe(4);
    expect(result({ Z1: '=2^3^2' })).toBe(64);
    expect(result({ Z1: '=50%' })).toBe(0.5);
    expect(result({ Z1: '=1/0' })).toBe('#DIV/0!');
    expect(result({ Z1: '="Pin "&3' })).toBe('Pin 3');
  });

  it('referencias, rangos y otras hojas', () => {
    expect(result({ A1: 10, A2: 20, A3: '=A1+A2', Z1: '=A3*2' })).toBe(60);
    expect(result({ A1: 1, A2: 2, A3: 3, Z1: '=SUMA(A1:A3)' })).toBe(6);
    expect(result({ A1: 1, A2: 'texto', A3: 3, Z1: '=SUM(A:A)' })).toBe(4);
    expect(result({ Z1: "=Ventas!B2*2" }, 'Z1', { Ventas: { B2: 21 } })).toBe(42);
    expect(result({ Z1: "='Mis ventas'!A1" }, 'Z1', { 'Mis ventas': { A1: 'ok' } })).toBe('ok');
  });

  it('detecta referencias circulares', () => {
    expect(result({ A1: '=Z1', Z1: '=A1+1' })).toBe('#CICLO!');
  });

  it('funciones en español con punto y coma', () => {
    const data = { A1: 'Pin', B1: 25, A2: 'Photocard', B2: 15, A3: 'Pin', B3: 25 };
    expect(result({ ...data, Z1: '=SI(B1>20;"caro";"barato")' })).toBe('caro');
    expect(result({ ...data, Z1: '=SUMAR.SI(A1:A3;"Pin";B1:B3)' })).toBe(50);
    expect(result({ ...data, Z1: '=CONTAR.SI(B1:B3;">20")' })).toBe(2);
    expect(result({ ...data, Z1: '=PROMEDIO(B1:B3)' })).toBeCloseTo(21.6667, 3);
    expect(result({ ...data, Z1: '=BUSCARV("Photocard";A1:B3;2;FALSO)' })).toBe(15);
    expect(result({ ...data, Z1: '=REDONDEAR(2.345;2)' })).toBe(2.35);
    expect(result({ ...data, Z1: '=SI.ERROR(1/0;"sin dato")' })).toBe('sin dato');
    expect(result({ ...data, Z1: '=CONCATENAR(A1;" $";B1)' })).toBe('Pin $25');
    expect(result({ ...data, Z1: '=SUMAR.SI.CONJUNTO(B1:B3;A1:A3;"Pin";B1:B3;">10")' })).toBe(50);
    expect(result({ ...data, Z1: '=CONTARA(A1:B3)' })).toBe(6);
    expect(result({ ...data, Z1: '=MAX(B1:B3)-MIN(B1:B3)' })).toBe(10);
    expect(result({ ...data, Z1: '=INDICE(A1:A3;COINCIDIR("Photocard";A1:A3;0))' })).toBe('Photocard');
  });

  it('fechas', () => {
    expect(result({ Z1: '=HOY()' })).toBe(dateToSerial(2026, 12, 8));
    expect(result({ Z1: '=MES(FECHA(2026;12;8))' })).toBe(12);
    expect(dateToSerial(1900, 3, 1)).toBe(61);
  });

  it('errores claros', () => {
    expect(result({ Z1: '=NOEXISTE(1)' })).toBe('#NAME?');
    expect(result({ Z1: '=1+' })).toBe('#VALUE!');
    expect(result({ Z1: '=Otra!A1' })).toBe('#REF!');
  });

  it('condiciones de SUMAR.SI', () => {
    expect(criterion('>=10')(10)).toBe(true);
    expect(criterion('<>listo')('pendiente')).toBe(true);
    expect(criterion('pin*')('Pin dorado')).toBe(true);
    expect(criterion(5)(5)).toBe(true);
  });

  it('al guardar, los nombres van en inglés y con comas', () => {
    expect(toEnglishFormula('SUMA(A1:A3;SI(B1>2;1;0))')).toBe('SUM(A1:A3,IF(B1>2,1,0))');
    expect(toEnglishFormula('CONCATENAR("a;b";A1)')).toBe('CONCATENATE("a;b",A1)');
  });
});

describe('formatos', async () => {
  const { displayValue, simpleFormat } = await import('./format');
  it('número, moneda, porcentaje y fecha', () => {
    expect(displayValue(1234.5, { format: 'number' })).toBe('1,234.50');
    expect(displayValue(-25, { format: 'currency' })).toBe('-$25.00');
    expect(displayValue(0.155, { format: 'percent' })).toBe('15.50%');
    expect(displayValue(0.15, { format: 'percent' })).toBe('15%');
    expect(displayValue(dateToSerial(2026, 12, 8), { format: 'date' })).toBe('08/12/2026');
    expect(displayValue(0.1 + 0.2, undefined)).toBe('0.3');
  });
  it('reconoce los formatos de Excel', () => {
    expect(simpleFormat('"$"#,##0.00')).toBe('currency');
    expect(simpleFormat('0.0%')).toBe('percent');
    expect(simpleFormat('dd/mm/yyyy')).toBe('date');
    expect(simpleFormat('#,##0')).toBe('number');
  });
});
