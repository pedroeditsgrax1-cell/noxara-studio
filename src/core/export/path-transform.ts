// Aplica una transformación afín a los datos de un trazado SVG (Etapa 10). Lo usa la exportación a
// SVG para dibujar los trazados ya escalados a su caja, igual que el lienzo (`Path2D.addPath` con
// una matriz): así el contorno conserva su grosor aunque la forma se estire en un solo eje. Los
// arcos se convierten en curvas de Bézier, que sí admiten cualquier transformación afín. Puro.

/** Matriz [a, b, c, d, e, f]: x' = a·x + c·y + e; y' = b·x + d·y + f. */
export type Matrix = readonly [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

interface Point {
  x: number;
  y: number;
}

const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** Lee comandos y números. Las banderas de los arcos pueden ir pegadas («a1 1 0 01 1 1»). */
export function tokenizePath(d: string): { command: string; args: number[] }[] {
  const out: { command: string; args: number[] }[] = [];
  let at = 0;
  const skip = () => {
    while (at < d.length && /[\s,]/.test(d[at] as string)) at += 1;
  };
  const readNumber = (): number | null => {
    skip();
    const match = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(d.slice(at));
    if (!match) return null;
    at += match[0].length;
    return Number(match[0]);
  };
  const readFlag = (): number | null => {
    skip();
    const char = d[at];
    if (char !== '0' && char !== '1') return null;
    at += 1;
    return Number(char);
  };
  let command = '';
  while (true) {
    skip();
    if (at >= d.length) break;
    const char = d[at] as string;
    if (/[a-zA-Z]/.test(char)) {
      command = char;
      at += 1;
      if (command.toUpperCase() === 'Z') {
        out.push({ command, args: [] });
        continue;
      }
    } else if (!command || command.toUpperCase() === 'Z') {
      throw new Error('trazado no válido');
    }
    const upper = command.toUpperCase();
    const count = ARGS[upper];
    if (count === undefined) throw new Error('trazado no válido');
    const args: number[] = [];
    for (let index = 0; index < count; index += 1) {
      const value = upper === 'A' && (index === 3 || index === 4) ? readFlag() : readNumber();
      if (value === null) throw new Error('trazado no válido');
      args.push(value);
    }
    out.push({ command, args });
    // Tras un «M», los pares siguientes son líneas.
    if (command === 'M') command = 'L';
    else if (command === 'm') command = 'l';
  }
  return out;
}

/** Arco de SVG (de `from` a `to`) en curvas cúbicas, según la nota de implementación del SVG. */
function arcToCubics(from: Point, rxIn: number, ryIn: number, angle: number, large: number, sweep: number, to: Point): number[][] {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0 || (from.x === to.x && from.y === to.y)) return [[from.x, from.y, to.x, to.y, to.x, to.y]];
  const phi = (angle * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (from.x - to.x) / 2;
  const dy = (from.y - to.y) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const sign = large === sweep ? -1 : 1;
  const numerator = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const denominator = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const factor = sign * Math.sqrt(Math.max(0, numerator / denominator));
  const cx1 = (factor * rx * y1) / ry;
  const cy1 = (-factor * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (from.x + to.x) / 2;
  const cy = sin * cx1 + cos * cy1 + (from.y + to.y) / 2;
  const vectorAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const length = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const value = Math.acos(Math.max(-1, Math.min(1, dot / length)));
    return ux * vy - uy * vx < 0 ? -value : value;
  };
  const theta = vectorAngle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let delta = vectorAngle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && delta > 0) delta -= Math.PI * 2;
  else if (sweep && delta < 0) delta += Math.PI * 2;
  const segments = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2)));
  const step = delta / segments;
  const kappa = (4 / 3) * Math.tan(step / 4);
  const point = (t: number) => {
    const x = rx * Math.cos(t);
    const y = ry * Math.sin(t);
    return { x: cos * x - sin * y + cx, y: sin * x + cos * y + cy };
  };
  const derivative = (t: number) => {
    const x = -rx * Math.sin(t);
    const y = ry * Math.cos(t);
    return { x: cos * x - sin * y, y: sin * x + cos * y };
  };
  const curves: number[][] = [];
  for (let index = 0; index < segments; index += 1) {
    const a = theta + step * index;
    const b = a + step;
    const p0 = point(a);
    const p1 = point(b);
    const d0 = derivative(a);
    const d1 = derivative(b);
    const end = index === segments - 1 ? to : p1;
    curves.push([p0.x + kappa * d0.x, p0.y + kappa * d0.y, p1.x - kappa * d1.x, p1.y - kappa * d1.y, end.x, end.y]);
  }
  return curves;
}

function format(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

/**
 * El trazado `d` con la matriz aplicada, en comandos absolutos M, L, C, Q y Z. Lanza un error si
 * el trazado no se puede leer (los de la app pasan antes por la validación de `d`).
 */
export function transformPath(d: string, m: Matrix): string {
  const apply = (x: number, y: number) => `${format(m[0] * x + m[2] * y + m[4])} ${format(m[1] * x + m[3] * y + m[5])}`;
  const parts: string[] = [];
  let current: Point = { x: 0, y: 0 };
  let start: Point = { x: 0, y: 0 };
  // Último punto de control (para S y T).
  let lastCubic: Point | null = null;
  let lastQuad: Point | null = null;
  for (const { command, args } of tokenizePath(d)) {
    const relative = command === command.toLowerCase();
    const upper = command.toUpperCase();
    const ox = relative ? current.x : 0;
    const oy = relative ? current.y : 0;
    let nextCubic: Point | null = null;
    let nextQuad: Point | null = null;
    switch (upper) {
      case 'M': {
        current = { x: (args[0] as number) + ox, y: (args[1] as number) + oy };
        start = current;
        parts.push(`M${apply(current.x, current.y)}`);
        break;
      }
      case 'L':
      case 'H':
      case 'V': {
        const x = upper === 'V' ? current.x : (args[0] as number) + ox;
        const y = upper === 'H' ? current.y : upper === 'V' ? (args[0] as number) + oy : (args[1] as number) + oy;
        current = { x, y };
        parts.push(`L${apply(x, y)}`);
        break;
      }
      case 'C':
      case 'S': {
        let c1: Point;
        let rest: number[];
        if (upper === 'C') {
          c1 = { x: (args[0] as number) + ox, y: (args[1] as number) + oy };
          rest = args.slice(2);
        } else {
          c1 = lastCubic ? { x: 2 * current.x - lastCubic.x, y: 2 * current.y - lastCubic.y } : current;
          rest = args;
        }
        const c2 = { x: (rest[0] as number) + ox, y: (rest[1] as number) + oy };
        const end = { x: (rest[2] as number) + ox, y: (rest[3] as number) + oy };
        parts.push(`C${apply(c1.x, c1.y)} ${apply(c2.x, c2.y)} ${apply(end.x, end.y)}`);
        nextCubic = c2;
        current = end;
        break;
      }
      case 'Q':
      case 'T': {
        const control: Point =
          upper === 'Q'
            ? { x: (args[0] as number) + ox, y: (args[1] as number) + oy }
            : lastQuad
              ? { x: 2 * current.x - lastQuad.x, y: 2 * current.y - lastQuad.y }
              : current;
        const rest = upper === 'Q' ? args.slice(2) : args;
        const end = { x: (rest[0] as number) + ox, y: (rest[1] as number) + oy };
        parts.push(`Q${apply(control.x, control.y)} ${apply(end.x, end.y)}`);
        nextQuad = control;
        current = end;
        break;
      }
      case 'A': {
        const end = { x: (args[5] as number) + ox, y: (args[6] as number) + oy };
        for (const curve of arcToCubics(current, args[0] as number, args[1] as number, args[2] as number, args[3] as number, args[4] as number, end)) {
          parts.push(`C${apply(curve[0] as number, curve[1] as number)} ${apply(curve[2] as number, curve[3] as number)} ${apply(curve[4] as number, curve[5] as number)}`);
        }
        current = end;
        break;
      }
      case 'Z':
        parts.push('Z');
        current = start;
        break;
    }
    lastCubic = nextCubic;
    lastQuad = nextQuad;
  }
  return parts.join('');
}
