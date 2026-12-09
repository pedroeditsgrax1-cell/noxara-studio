// Iconos de Lucide (licencia ISC) convertidos a piezas del modelo. La lista es corta a
// propósito: scripts/generate-icons.mjs copia solo estos. Los demás (casi 2 000) están en
// more-icons.ts y se cargan aparte, al buscar en «Más iconos» (versión 1.2.2).
import { ellipsePath, pointsPath, roundedRectPath } from '../document/vector';
import type { VectorPart } from '../document/model';
import { ICON_NODES } from './icon-data';

export const ICON_STROKE = '#111111';

function num(value: string | number | undefined): number {
  return Number(value ?? 0);
}

export function nodePath(tag: string, attrs: Record<string, string | number>): string {
  switch (tag) {
    case 'path':
      return String(attrs.d ?? '');
    case 'circle':
      return ellipsePath(num(attrs.cx), num(attrs.cy), num(attrs.r), num(attrs.r));
    case 'ellipse':
      return ellipsePath(num(attrs.cx), num(attrs.cy), num(attrs.rx), num(attrs.ry));
    case 'rect':
      return roundedRectPath(num(attrs.x), num(attrs.y), num(attrs.width), num(attrs.height), num(attrs.rx));
    case 'line':
      return `M${num(attrs.x1)} ${num(attrs.y1)}L${num(attrs.x2)} ${num(attrs.y2)}`;
    case 'polyline':
    case 'polygon': {
      const values = String(attrs.points ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
      const points = [];
      for (let index = 0; index + 1 < values.length; index += 2) points.push({ x: values[index] as number, y: values[index + 1] as number });
      const path = pointsPath(points);
      return tag === 'polygon' ? path : path.slice(0, -1);
    }
    default:
      return '';
  }
}

export interface IconEntry {
  id: string;
  parts: VectorPart[];
}

export const ICONS: readonly IconEntry[] = Object.entries(ICON_NODES).map(([id, nodes]) => ({
  id,
  parts: nodes
    .map(([tag, attrs]) => nodePath(tag, attrs))
    .filter((d) => d !== '')
    .map((d) => ({
      d,
      fill: null,
      stroke: ICON_STROKE,
      strokeWidth: 2,
      opacity: 1,
      linecap: 'round' as const,
      linejoin: 'round' as const,
      fillRule: 'nonzero' as const,
      transform: null,
    })),
}));
