// Cómo se ve un valor en la celda según su formato (versión 1.2.3). Puro.
import { formatGeneral, FormulaError, serialToDate, type Scalar } from './formula';
import type { CellStyle, NumberFormat } from './model';

/** Formato de número de Excel para cada formato sencillo (se usa al guardar). */
export const EXCEL_FORMATS: Record<NumberFormat, string> = {
  general: 'General',
  number: '#,##0.00',
  currency: '"$"#,##0.00',
  percent: '0%',
  date: 'dd/mm/yyyy',
  text: '@',
};

/** Formato sencillo que corresponde a un formato de Excel cualquiera. */
export function simpleFormat(raw: string | undefined): NumberFormat {
  if (!raw || raw === 'General') return 'general';
  if (raw === '@') return 'text';
  if (raw.includes('%')) return 'percent';
  if (/[$€]|\[\$/.test(raw)) return 'currency';
  if (/[dy]/i.test(raw.replace(/"[^"]*"/g, '')) || /m{1,4}[/-]/i.test(raw)) return 'date';
  if (/[0#]/.test(raw)) return 'number';
  return 'general';
}

function decimalsOf(raw: string | undefined, fallback: number): number {
  const match = raw ? /\.(0+)/.exec(raw) : null;
  return match ? match[1]!.length : fallback;
}

/** Texto que se ve en la celda. */
export function displayValue(value: Scalar, style: CellStyle | undefined): string {
  if (value === null) return '';
  if (value instanceof FormulaError) return value.code;
  if (typeof value === 'boolean') return value ? 'VERDADERO' : 'FALSO';
  if (typeof value === 'string') return value;
  const format = style?.format ?? simpleFormat(style?.rawFormat);
  switch (format) {
    case 'number': {
      const decimals = decimalsOf(style?.rawFormat, 2);
      return value.toLocaleString('es-MX', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }
    case 'currency': {
      const decimals = decimalsOf(style?.rawFormat, 2);
      const body = Math.abs(value).toLocaleString('es-MX', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      return `${value < 0 ? '-' : ''}$${body}`;
    }
    case 'percent': {
      const decimals = decimalsOf(style?.rawFormat, Number.isInteger(value * 100) ? 0 : 2);
      return `${(value * 100).toFixed(decimals)}%`;
    }
    case 'date': {
      const date = serialToDate(value);
      const day = String(date.getUTCDate()).padStart(2, '0');
      const month = String(date.getUTCMonth() + 1).padStart(2, '0');
      return `${day}/${month}/${date.getUTCFullYear()}`;
    }
    default:
      return formatGeneral(value);
  }
}

/** Alineación por omisión: números a la derecha, textos a la izquierda, como en Excel. */
export function defaultAlign(value: Scalar): 'left' | 'right' | 'center' {
  if (typeof value === 'number') return 'right';
  if (typeof value === 'boolean' || value instanceof FormulaError) return 'center';
  return 'left';
}
