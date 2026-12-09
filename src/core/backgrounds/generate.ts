// Fondos listos (versión 1.2.2): fondos, texturas y efectos que la app dibuja sola. No se
// descarga ninguna foto de nadie, así que son libres de usar y nunca traen nada inapropiado.
// Cada fondo es una receta + una paleta + una semilla: la misma semilla da el mismo dibujo.

export type BackgroundStyle =
  | 'aurora'
  | 'bokeh'
  | 'galaxy'
  | 'waves'
  | 'blobs'
  | 'sunburst'
  | 'halftone'
  | 'confetti'
  | 'grid-neon'
  | 'paper'
  | 'lowpoly'
  | 'stripes';

export interface BackgroundRecipe {
  style: BackgroundStyle;
  name: string;
  /** Cinco colores: fondo oscuro, fondo claro y tres de acento. */
  palette: readonly [string, string, string, string, string];
}

export const PALETTES: Record<string, readonly [string, string, string, string, string]> = {
  noche: ['#0B0614', '#2B1055', '#7C3AED', '#A78BFA', '#22D3EE'],
  atardecer: ['#2D0B2E', '#FF6B6B', '#FFD166', '#F72585', '#FF9F1C'],
  oceano: ['#03111F', '#0B3D5C', '#22D3EE', '#38BDF8', '#A7F3D0'],
  bosque: ['#051F14', '#14532D', '#34D399', '#A3E635', '#FDE68A'],
  caramelo: ['#FFF1F7', '#FFD6E8', '#FF5E9C', '#7C3AED', '#00C2FF'],
  arena: ['#F7F0E3', '#E9DCC3', '#C08552', '#8C5A3C', '#2F2F2F'],
  fuego: ['#140602', '#7F1D1D', '#F97316', '#FACC15', '#EF4444'],
  hielo: ['#F0F9FF', '#BAE6FD', '#38BDF8', '#6366F1', '#FFFFFF'],
};

const STYLE_NAMES: Record<BackgroundStyle, string> = {
  aurora: 'Aurora',
  bokeh: 'Luces bokeh',
  galaxy: 'Galaxia',
  waves: 'Ondas',
  blobs: 'Manchas suaves',
  sunburst: 'Rayos de sol',
  halftone: 'Semitono',
  confetti: 'Confeti',
  'grid-neon': 'Cuadrícula neón',
  paper: 'Papel',
  lowpoly: 'Polígonos',
  stripes: 'Rayas diagonales',
};

/** Las recetas que se ofrecen: cada estilo con sus mejores paletas. */
export const RECIPES: readonly BackgroundRecipe[] = (
  [
    ['aurora', ['noche', 'oceano', 'bosque']],
    ['bokeh', ['noche', 'atardecer', 'fuego']],
    ['galaxy', ['noche', 'oceano']],
    ['waves', ['oceano', 'atardecer', 'caramelo']],
    ['blobs', ['caramelo', 'hielo', 'atardecer']],
    ['sunburst', ['fuego', 'atardecer', 'caramelo']],
    ['halftone', ['noche', 'caramelo', 'arena']],
    ['confetti', ['caramelo', 'noche', 'hielo']],
    ['grid-neon', ['noche', 'oceano']],
    ['paper', ['arena', 'hielo']],
    ['lowpoly', ['noche', 'oceano', 'fuego', 'bosque']],
    ['stripes', ['caramelo', 'noche', 'arena']],
  ] as const
).flatMap(([style, palettes]) =>
  palettes.map((palette) => ({ style, name: `${STYLE_NAMES[style]} · ${palette}`, palette: PALETTES[palette] as BackgroundRecipe['palette'] })),
);

/** Números al azar repetibles (mulberry32). */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Color con transparencia (0 a 1) en formato #RRGGBBAA. */
export function withAlpha(hex: string, alpha: number): string {
  return `${hex.slice(0, 7)}${Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0')}`;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function radial(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, withAlpha(color, alpha));
  gradient.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function grain(ctx: Ctx, width: number, height: number, random: () => number, amount: number): void {
  const count = Math.round((width * height) / 90);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = random() > 0.5 ? withAlpha('#FFFFFF', amount * random()) : withAlpha('#000000', amount * random());
    ctx.fillRect(random() * width, random() * height, 1.2, 1.2);
  }
}

/** Dibuja la receta en un lienzo del tamaño dado. */
export function paintBackground(ctx: Ctx, width: number, height: number, recipe: BackgroundRecipe, seed: number): void {
  const random = seeded(seed);
  const [dark, light, a, b, c] = recipe.palette;
  const accents = [a, b, c];
  const pick = () => accents[Math.floor(random() * accents.length)] as string;
  const side = Math.max(width, height);
  const base = (color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
  };
  ctx.save();
  switch (recipe.style) {
    case 'aurora': {
      base(dark);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) radial(ctx, random() * width, random() * height * 0.7, side * (0.35 + random() * 0.4), pick(), 0.35);
      ctx.globalCompositeOperation = 'source-over';
      grain(ctx, width, height, random, 0.05);
      break;
    }
    case 'bokeh': {
      base(dark);
      radial(ctx, width / 2, height / 2, side * 0.8, light, 0.5);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 70; i++) {
        const r = side * (0.01 + random() * 0.06);
        ctx.fillStyle = withAlpha(pick(), 0.08 + random() * 0.25);
        ctx.beginPath();
        ctx.arc(random() * width, random() * height, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'galaxy': {
      base(dark);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) radial(ctx, random() * width, random() * height, side * (0.25 + random() * 0.35), pick(), 0.28);
      const stars = Math.round((width * height) / 1400);
      for (let i = 0; i < stars; i++) {
        const big = random() > 0.97;
        ctx.fillStyle = withAlpha('#FFFFFF', 0.4 + random() * 0.6);
        ctx.beginPath();
        ctx.arc(random() * width, random() * height, big ? 1.8 + random() * 1.5 : 0.4 + random() * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'waves': {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, light);
      sky.addColorStop(1, dark);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      const layers = 6;
      for (let layer = 0; layer < layers; layer++) {
        const y0 = height * (0.35 + (layer / layers) * 0.6);
        const amp = height * (0.02 + random() * 0.05);
        const freq = 1 + random() * 2.5;
        const phase = random() * Math.PI * 2;
        ctx.fillStyle = withAlpha(accents[layer % 3] as string, 0.35 + layer * 0.08);
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += Math.max(2, width / 200)) ctx.lineTo(x, y0 + Math.sin((x / width) * Math.PI * 2 * freq + phase) * amp);
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'blobs': {
      base(light);
      ctx.filter = `blur(${Math.round(side * 0.06)}px)`;
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = withAlpha(pick(), 0.55);
        ctx.beginPath();
        ctx.ellipse(random() * width, random() * height, side * (0.15 + random() * 0.2), side * (0.12 + random() * 0.18), random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.filter = 'none';
      grain(ctx, width, height, random, 0.04);
      break;
    }
    case 'sunburst': {
      base(a);
      const cx = width / 2;
      const cy = height * (0.4 + random() * 0.2);
      const rays = 24 + Math.floor(random() * 12);
      ctx.fillStyle = withAlpha(b, 0.55);
      for (let i = 0; i < rays; i += 2) {
        const a0 = (i / rays) * Math.PI * 2;
        const a1 = ((i + 1) / rays) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a0) * side * 2, cy + Math.sin(a0) * side * 2);
        ctx.lineTo(cx + Math.cos(a1) * side * 2, cy + Math.sin(a1) * side * 2);
        ctx.closePath();
        ctx.fill();
      }
      radial(ctx, cx, cy, side * 0.45, '#FFFFFF', 0.35);
      break;
    }
    case 'halftone': {
      const sky = ctx.createLinearGradient(0, 0, width, height);
      sky.addColorStop(0, a);
      sky.addColorStop(1, dark);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      const step = side / (40 + random() * 30);
      ctx.fillStyle = withAlpha(light, 0.75);
      for (let y = 0; y < height + step; y += step) {
        for (let x = 0; x < width + step; x += step) {
          const t = (x / width + y / height) / 2;
          ctx.beginPath();
          ctx.arc(x + (Math.round(y / step) % 2) * (step / 2), y, Math.max(0.3, step * 0.45 * t), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'confetti': {
      base(recipe.palette === PALETTES.noche ? dark : '#FFFFFF');
      const pieces = Math.round((width * height) / (side * side) * 260);
      for (let i = 0; i < pieces; i++) {
        ctx.save();
        ctx.translate(random() * width, random() * height);
        ctx.rotate(random() * Math.PI);
        ctx.fillStyle = pick();
        const s = side * (0.006 + random() * 0.012);
        if (random() > 0.5) ctx.fillRect(-s, -s / 3, s * 2, s * 0.7);
        else {
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      break;
    }
    case 'grid-neon': {
      base(dark);
      const horizon = height * 0.45;
      radial(ctx, width / 2, horizon, side * 0.6, a, 0.45);
      ctx.strokeStyle = withAlpha(c, 0.7);
      ctx.lineWidth = Math.max(1, side * 0.002);
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const y = horizon + (height - horizon) * t * t;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      for (let i = -14; i <= 14; i++) {
        ctx.beginPath();
        ctx.moveTo(width / 2 + i * width * 0.01, horizon);
        ctx.lineTo(width / 2 + i * width * 0.12, height);
        ctx.stroke();
      }
      break;
    }
    case 'paper': {
      base(dark);
      grain(ctx, width, height, random, 0.06);
      ctx.strokeStyle = withAlpha(b, 0.05);
      for (let i = 0; i < 400; i++) {
        const x = random() * width;
        const y = random() * height;
        ctx.lineWidth = 0.5 + random();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (random() - 0.5) * side * 0.05, y + (random() - 0.5) * side * 0.05);
        ctx.stroke();
      }
      radial(ctx, width / 2, height / 2, side * 0.9, light, 0.25);
      break;
    }
    case 'lowpoly': {
      const cols = 8;
      const rows = Math.max(4, Math.round((cols * height) / width));
      const points: { x: number; y: number }[][] = [];
      for (let r = 0; r <= rows; r++) {
        const row: { x: number; y: number }[] = [];
        for (let col = 0; col <= cols; col++) {
          const jitter = col === 0 || col === cols || r === 0 || r === rows ? 0 : 0.35;
          row.push({ x: (col + (random() - 0.5) * jitter) * (width / cols), y: (r + (random() - 0.5) * jitter) * (height / rows) });
        }
        points.push(row);
      }
      const colors = [dark, light, a, b];
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const p = points[r]![col]!;
          const q = points[r]![col + 1]!;
          const s = points[r + 1]![col]!;
          const u = points[r + 1]![col + 1]!;
          for (const tri of [
            [p, q, u],
            [p, u, s],
          ]) {
            const t = ((tri[0]!.x + tri[1]!.x + tri[2]!.x) / 3 / width + (tri[0]!.y + tri[1]!.y + tri[2]!.y) / 3 / height) / 2;
            const index = Math.min(colors.length - 2, Math.floor(t * (colors.length - 1)));
            ctx.fillStyle = colors[index] as string;
            ctx.beginPath();
            ctx.moveTo(tri[0]!.x, tri[0]!.y);
            ctx.lineTo(tri[1]!.x, tri[1]!.y);
            ctx.lineTo(tri[2]!.x, tri[2]!.y);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = withAlpha(random() > 0.5 ? '#FFFFFF' : '#000000', random() * 0.12);
            ctx.fill();
          }
        }
      }
      break;
    }
    case 'stripes': {
      base(light);
      const band = side * (0.03 + random() * 0.04);
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-Math.PI / 4);
      for (let x = -side * 1.5, i = 0; x < side * 1.5; x += band, i++) {
        if (i % 2 === 0) continue;
        ctx.fillStyle = withAlpha(accents[Math.floor(i / 2) % 3] as string, 0.85);
        ctx.fillRect(x, -side * 1.5, band, side * 3);
      }
      break;
    }
  }
  ctx.restore();
}
