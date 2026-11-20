// Kit de marca (mejora, bloque 5). Puro: lectura segura de lo guardado, colores del documento y
// «aplicar el kit» a una página (tipografías por papel y colores de la marca). Los colores de aquí
// son contenido del diseño de la persona, no de la interfaz.
import { walkObjects, type DocumentObject, type NoxaraDocument, type Page, type PageBackground, type TextObject } from '../document/model';

export const FONT_ROLES = ['title', 'subtitle', 'body'] as const;
export type FontRole = (typeof FONT_ROLES)[number];

export interface BrandKit {
  colors: string[];
  fonts: Record<FontRole, string>;
  /** Ids de recursos de imagen de la biblioteca. */
  logos: string[];
}

export const MAX_BRAND_COLORS = 24;
export const MAX_BRAND_LOGOS = 12;
const COLOR = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const FAMILY = /^[\p{L}\p{N} _-]{1,80}$/u;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export const DEFAULT_BRAND_KIT: BrandKit = {
  colors: [],
  fonts: { title: 'Sora Variable', subtitle: 'Montserrat Variable', body: 'Inter Variable' },
  logos: [],
};

/** Color en la forma que guarda el kit: #RRGGBB o #RRGGBBAA, en mayúsculas. */
export function normalizeColor(value: string): string | null {
  const clean = value.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) return `#${[...clean.slice(1)].map((digit) => digit + digit).join('')}`.toUpperCase();
  return COLOR.test(clean) ? clean.toUpperCase() : null;
}

/** Lee un kit guardado: lo que no tenga sentido se descarta y queda lo de omisión. */
export function parseBrandKit(value: unknown): BrandKit {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return DEFAULT_BRAND_KIT;
  const raw = value as Record<string, unknown>;
  const colors = Array.isArray(raw.colors) ? raw.colors.flatMap((entry) => (typeof entry === 'string' ? (normalizeColor(entry) ?? []) : [])) : [];
  const fontsRaw = typeof raw.fonts === 'object' && raw.fonts !== null ? (raw.fonts as Record<string, unknown>) : {};
  const font = (role: FontRole) => {
    const entry = fontsRaw[role];
    return typeof entry === 'string' && FAMILY.test(entry) ? entry : DEFAULT_BRAND_KIT.fonts[role];
  };
  const logos = Array.isArray(raw.logos) ? raw.logos.filter((entry): entry is string => typeof entry === 'string' && SAFE_ID.test(entry)) : [];
  return {
    colors: [...new Set(colors)].slice(0, MAX_BRAND_COLORS),
    fonts: { title: font('title'), subtitle: font('subtitle'), body: font('body') },
    logos: [...new Set(logos)].slice(0, MAX_BRAND_LOGOS),
  };
}

export function addBrandColor(kit: BrandKit, color: string): BrandKit {
  const clean = normalizeColor(color);
  if (!clean || kit.colors.includes(clean) || kit.colors.length >= MAX_BRAND_COLORS) return kit;
  return { ...kit, colors: [...kit.colors, clean] };
}

export function removeBrandColor(kit: BrandKit, color: string): BrandKit {
  return { ...kit, colors: kit.colors.filter((entry) => entry !== color) };
}

// ---- Colores del documento ----

function paintsOfObject(object: DocumentObject, add: (color: string, weight: number) => void): void {
  const area = Math.max(1, object.width * object.height);
  switch (object.type) {
    case 'rect':
    case 'ellipse':
    case 'polygon':
    case 'star':
      if (object.gradient) {
        add(object.gradient.from, area / 2);
        add(object.gradient.to, area / 2);
      } else {
        add(object.fill, area);
      }
      if (object.stroke && object.strokeWidth > 0) add(object.stroke, area / 10);
      break;
    case 'line':
      add(object.stroke, area);
      break;
    case 'frame':
      add(object.fill, area / 4);
      break;
    case 'vector':
      for (const part of object.parts) {
        if (part.fill) add(part.fill, area / Math.max(1, object.parts.length));
        if (part.stroke) add(part.stroke, area / (4 * Math.max(1, object.parts.length)));
      }
      break;
    case 'text':
      if (object.gradient) {
        add(object.gradient.from, area / 2);
        add(object.gradient.to, area / 2);
      } else {
        add(object.color, area);
      }
      if (object.stroke && object.strokeWidth > 0) add(object.stroke, area / 10);
      if (object.box) add(object.box.color, area);
      if (object.highlight) add(object.highlight.color, area / 4);
      break;
    default:
      break;
  }
}

function paintsOfBackground(background: PageBackground, area: number, add: (color: string, weight: number) => void): void {
  switch (background.type) {
    case 'solid':
      add(background.color, area);
      break;
    case 'linear':
      add(background.from, area / 2);
      add(background.to, area / 2);
      break;
    case 'pattern':
    case 'texture':
      add(background.base, area * 0.7);
      add(background.color, area * 0.3);
      break;
    default:
      break;
  }
}

/** Colores que usa el documento (fondos, formas, textos), del más presente al menos. Sin repetir. */
export function documentColors(doc: Pick<NoxaraDocument, 'pages' | 'width' | 'height'>, limit = 16): string[] {
  const weights = new Map<string, number>();
  const add = (color: string, weight: number) => {
    const clean = normalizeColor(color);
    // Lo totalmente transparente no cuenta como color del documento.
    if (!clean || (clean.length === 9 && clean.endsWith('00'))) return;
    weights.set(clean, (weights.get(clean) ?? 0) + weight);
  };
  for (const page of doc.pages) {
    paintsOfBackground(page.background, doc.width * doc.height, add);
    walkObjects(page.objects, (object) => paintsOfObject(object, add));
  }
  return [...weights.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([color]) => color);
}

// ---- Contraste ----

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function rgb(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1, 7), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function relativeLuminance(color: string): number {
  const [r, g, b] = rgb(color);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Casi blanco, casi negro o gris: se conserva al aplicar el kit (da legibilidad). */
function isNeutral(color: string): boolean {
  const [r, g, b] = rgb(color);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min < 20;
}

// ---- Aplicar el kit ----

/** Papel de cada texto según su tamaño frente al mayor de la página. */
export function fontRoleOf(fontSize: number, largest: number): FontRole {
  if (fontSize >= largest * 0.7) return 'title';
  if (fontSize >= largest * 0.4) return 'subtitle';
  return 'body';
}

/** Color principal detrás de los textos: el del fondo de la página. */
function backdropOf(background: PageBackground): string | null {
  if (background.type === 'solid') return background.color;
  if (background.type === 'linear') return background.from;
  if (background.type === 'pattern' || background.type === 'texture') return background.base;
  return null;
}

/** Del kit (o blanco y casi negro), el color de texto que mejor se lee sobre `backdrop`. */
export function readableOn(backdrop: string, kit: BrandKit): string {
  const candidates = [...kit.colors, '#FFFFFF', '#111111'];
  const good = candidates.find((color) => contrastRatio(color.slice(0, 7), backdrop.slice(0, 7)) >= 4.5);
  return good ?? (relativeLuminance(backdrop.slice(0, 7)) > 0.4 ? '#111111' : '#FFFFFF');
}

/**
 * Aplica el kit a una página: cada texto toma la tipografía de su papel (título, subtítulo o
 * cuerpo) y los colores del diseño (no los neutros) pasan a los de la marca, por orden de presencia.
 * Después, un texto que ya no se lea sobre el fondo pasa a un color legible.
 */
export function applyBrandToPage(page: Page, kit: BrandKit, size: { width: number; height: number }): Page {
  const texts: TextObject[] = [];
  walkObjects(page.objects, (object) => {
    if (object.type === 'text') texts.push(object);
  });
  const largest = Math.max(1, ...texts.map((text) => text.fontSize));
  const ranked = documentColors({ pages: [page], width: size.width, height: size.height }, 64).filter((color) => !isNeutral(color));
  const mapping = new Map<string, string>();
  if (kit.colors.length > 0) ranked.forEach((color, index) => mapping.set(color.slice(0, 7), kit.colors[index % kit.colors.length] as string));
  const swap = (color: string): string => {
    const clean = normalizeColor(color);
    if (!clean) return color;
    const next = mapping.get(clean.slice(0, 7));
    if (!next) return color;
    // Se conserva la transparencia que tuviera el color original.
    return clean.length === 9 ? `${next.slice(0, 7)}${clean.slice(7)}` : next;
  };
  const background = recolorBackground(page.background, swap);
  const backdrop = backdropOf(background);
  const recolor = (object: DocumentObject): DocumentObject => {
    switch (object.type) {
      case 'rect':
      case 'ellipse':
      case 'polygon':
      case 'star':
        return {
          ...object,
          fill: swap(object.fill),
          stroke: object.stroke ? swap(object.stroke) : null,
          gradient: object.gradient ? { ...object.gradient, from: swap(object.gradient.from), to: swap(object.gradient.to) } : null,
        };
      case 'line':
        return { ...object, stroke: swap(object.stroke) };
      case 'frame':
        return { ...object, fill: swap(object.fill) };
      case 'text': {
        const role = fontRoleOf(object.fontSize, largest);
        let next: TextObject = {
          ...object,
          fontFamily: kit.fonts[role] || object.fontFamily,
          color: swap(object.color),
          gradient: object.gradient ? { ...object.gradient, from: swap(object.gradient.from), to: swap(object.gradient.to) } : null,
          box: object.box ? { ...object.box, color: swap(object.box.color) } : (object.box ?? null),
          highlight: object.highlight ? { ...object.highlight, color: swap(object.highlight.color) } : (object.highlight ?? null),
        };
        // Sin caja propia, el texto se lee sobre el fondo de la página.
        const behind = next.box ? next.box.color : backdrop;
        if (behind && !next.gradient && contrastRatio(next.color.slice(0, 7), behind.slice(0, 7)) < 3) next = { ...next, color: readableOn(behind, kit) };
        if (object.box === undefined) delete next.box;
        if (object.highlight === undefined) delete next.highlight;
        return next;
      }
      case 'group':
        return { ...object, children: object.children.map(recolor) };
      default:
        return object;
    }
  };
  return { ...page, background, objects: page.objects.map(recolor) };
}

function recolorBackground(background: PageBackground, swap: (color: string) => string): PageBackground {
  switch (background.type) {
    case 'solid':
      return { ...background, color: swap(background.color) };
    case 'linear':
      return { ...background, from: swap(background.from), to: swap(background.to) };
    case 'pattern':
    case 'texture':
      return { ...background, color: swap(background.color), base: swap(background.base) };
    default:
      return background;
  }
}
