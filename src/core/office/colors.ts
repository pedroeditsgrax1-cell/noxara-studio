// Colores de los archivos de Office (versión 1.2.3). Puro.

/** «FF0D203D» (ARGB de Excel) → «#0D203D». */
export function argbToHex(argb: string | undefined): string | undefined {
  if (!argb || !/^[0-9a-f]{6,8}$/i.test(argb)) return undefined;
  return `#${argb.slice(-6).toUpperCase()}`;
}

/** «#0D203D» → «FF0D203D». */
export const hexToArgb = (hex: string) => `FF${hex.replace('#', '').toUpperCase()}`;

export const isBlack = (hex: string) => hex.toUpperCase() === '#000000';

/** Color de CSS («rgb(1, 2, 3)» o «#abc») → «010203» (como lo pide Word); transparente → nada. */
export function hexColor(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(value);
  if (rgb) {
    if (rgb[4] !== undefined && Number(rgb[4]) === 0) return undefined;
    return [rgb[1], rgb[2], rgb[3]].map((part) => Number(part).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!hex) return undefined;
  const digits = hex[1]!.length === 3 ? [...hex[1]!].map((char) => char + char).join('') : hex[1]!;
  return digits.toUpperCase();
}
