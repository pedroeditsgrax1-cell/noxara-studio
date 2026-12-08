// Del código QR a un dibujo vectorial de Noxara (versión 1.2.2): se ve nítido a cualquier tamaño,
// se imprime sin pixelarse y se exporta en SVG y PDF como cualquier figura.
import type { VectorPart } from '../document/model';
import { isFinderModule, type QrMatrix } from './encode';

export type QrModuleStyle = 'square' | 'dots' | 'rounded';
export type QrEyeStyle = 'square' | 'rounded' | 'circle';

export interface QrLook {
  modules: QrModuleStyle;
  eyes: QrEyeStyle;
  color: string;
  /** Color de las esquinas (los tres cuadros). Si falta, el mismo `color`. */
  eyeColor?: string;
  /** Fondo. `null` deja el fondo transparente (cuidado: necesita contraste con lo que haya atrás). */
  background: string | null;
  /** Margen blanco alrededor, en módulos. La norma pide 4. */
  margin: number;
}

export const QR_DEFAULT_LOOK: QrLook = { modules: 'square', eyes: 'square', color: '#000000', background: '#FFFFFF', margin: 4 };

const n = (value: number) => (Math.round(value * 1000) / 1000).toString();

function part(d: string, fill: string, fillRule: VectorPart['fillRule'] = 'nonzero'): VectorPart {
  return { d, fill, stroke: null, strokeWidth: 0, opacity: 1, linecap: 'butt', linejoin: 'miter', fillRule, transform: null };
}

function rect(x: number, y: number, w: number, h: number): string {
  return `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
}

function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  const radius = Math.min(r, w / 2, h / 2);
  return (
    `M${n(x + radius)} ${n(y)}h${n(w - 2 * radius)}a${n(radius)} ${n(radius)} 0 0 1 ${n(radius)} ${n(radius)}` +
    `v${n(h - 2 * radius)}a${n(radius)} ${n(radius)} 0 0 1 ${n(-radius)} ${n(radius)}` +
    `h${n(-(w - 2 * radius))}a${n(radius)} ${n(radius)} 0 0 1 ${n(-radius)} ${n(-radius)}` +
    `v${n(-(h - 2 * radius))}a${n(radius)} ${n(radius)} 0 0 1 ${n(radius)} ${n(-radius)}z`
  );
}

function circle(cx: number, cy: number, r: number): string {
  return `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;
}

/** Un cuadro de ubicación: aro de 7 × 7 y centro de 3 × 3. */
function eye(x: number, y: number, style: QrEyeStyle): { ring: string; center: string } {
  if (style === 'circle') return { ring: `${circle(x + 3.5, y + 3.5, 3.5)}${circle(x + 3.5, y + 3.5, 2.5)}`, center: circle(x + 3.5, y + 3.5, 1.5) };
  if (style === 'rounded') return { ring: `${roundRect(x, y, 7, 7, 2.2)}${roundRect(x + 1, y + 1, 5, 5, 1.4)}`, center: roundRect(x + 2, y + 2, 3, 3, 0.9) };
  return { ring: `${rect(x, y, 7, 7)}${rect(x + 1, y + 1, 5, 5)}`, center: rect(x + 2, y + 2, 3, 3) };
}

/** Piezas del dibujo. La caja mide `size + 2 × margen` módulos por lado. */
export function qrParts(matrix: QrMatrix, look: QrLook): { viewWidth: number; viewHeight: number; parts: VectorPart[] } {
  const { size, modules } = matrix;
  const m = Math.max(0, look.margin);
  const side = size + 2 * m;
  const parts: VectorPart[] = [];
  if (look.background) parts.push(part(rect(0, 0, side, side), look.background));

  let data = '';
  for (let y = 0; y < size; y++) {
    const row = modules[y] as boolean[];
    if (look.modules === 'square') {
      // Las corridas de módulos seguidos van en un solo rectángulo: el dibujo pesa mucho menos.
      for (let x = 0; x < size; x++) {
        if (!row[x] || isFinderModule(size, x, y)) continue;
        let end = x;
        while (end + 1 < size && row[end + 1] && !isFinderModule(size, end + 1, y)) end++;
        data += rect(x + m, y + m, end - x + 1, 1);
        x = end;
      }
    } else {
      for (let x = 0; x < size; x++) {
        if (!row[x] || isFinderModule(size, x, y)) continue;
        data += look.modules === 'dots' ? circle(x + m + 0.5, y + m + 0.5, 0.46) : roundRect(x + m + 0.04, y + m + 0.04, 0.92, 0.92, 0.32);
      }
    }
  }
  if (data) parts.push(part(data, look.color));

  const eyeColor = look.eyeColor ?? look.color;
  for (const [x, y] of [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ] as const) {
    const shape = eye(x + m, y + m, look.eyes);
    parts.push(part(shape.ring, eyeColor, 'evenodd'));
    parts.push(part(shape.center, eyeColor));
  }
  return { viewWidth: side, viewHeight: side, parts };
}

// ---- Contenidos listos ----

export type QrContent =
  | { kind: 'link'; url: string }
  | { kind: 'text'; text: string }
  | { kind: 'whatsapp'; phone: string; message: string }
  | { kind: 'wifi'; ssid: string; password: string; hidden: boolean }
  | { kind: 'email'; to: string; subject: string }
  | { kind: 'phone'; phone: string };

/** Escapa los caracteres especiales del formato WIFI:. */
function wifiEscape(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

/** El texto que guarda el código. Vacío si falta lo esencial. */
export function qrText(content: QrContent): string {
  switch (content.kind) {
    case 'link': {
      const url = content.url.trim();
      if (!url) return '';
      return /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`;
    }
    case 'text':
      return content.text;
    case 'whatsapp': {
      const phone = content.phone.replace(/\D/g, '');
      if (!phone) return '';
      const message = content.message.trim();
      return `https://wa.me/${phone}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
    }
    case 'wifi':
      if (!content.ssid.trim()) return '';
      return `WIFI:T:${content.password ? 'WPA' : 'nopass'};S:${wifiEscape(content.ssid)};${content.password ? `P:${wifiEscape(content.password)};` : ''}${content.hidden ? 'H:true;' : ''};`;
    case 'email': {
      const to = content.to.trim();
      if (!to) return '';
      return `mailto:${to}${content.subject.trim() ? `?subject=${encodeURIComponent(content.subject.trim())}` : ''}`;
    }
    case 'phone': {
      const phone = content.phone.replace(/[^\d+]/g, '');
      return phone ? `tel:${phone}` : '';
    }
  }
}
