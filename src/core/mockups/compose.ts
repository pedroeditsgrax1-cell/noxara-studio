// Mockups (versión 1.2.2): tu diseño puesto en una chapa, una carta, un sticker, un teléfono o un
// cartel, con luz y sombra, para promocionarlo en redes. Todo dibujado por la app (sin fotos de
// terceros). Recibe la página ya dibujada como imagen.

export type MockupKind = 'pin' | 'card' | 'sticker' | 'phone' | 'poster';

export interface MockupScene {
  kind: MockupKind;
  /** Color de la mesa o pared. */
  surface: string;
  /** Lado del cuadrado que sale (px). */
  size: number;
}

export const MOCKUP_KINDS: readonly { kind: MockupKind; name: string }[] = [
  { kind: 'pin', name: 'Chapa o pin' },
  { kind: 'card', name: 'Carta coleccionable' },
  { kind: 'sticker', name: 'Sticker' },
  { kind: 'phone', name: 'Teléfono' },
  { kind: 'poster', name: 'Cartel en la pared' },
];

export const MOCKUP_SURFACES = ['#E9E4DC', '#1F1B2E', '#F4C7C3', '#BFD8D2', '#2B2B2B', '#FFFFFF'] as const;

type Ctx = CanvasRenderingContext2D;

export interface Source {
  image: CanvasImageSource;
  width: number;
  height: number;
}

/** Cómo cabe la imagen en una caja: `cover` llena (recorta), `contain` cabe entera. */
export function fitBox(source: { width: number; height: number }, box: { width: number; height: number }, mode: 'cover' | 'contain'): { width: number; height: number } {
  const scale = mode === 'cover' ? Math.max(box.width / source.width, box.height / source.height) : Math.min(box.width / source.width, box.height / source.height);
  return { width: source.width * scale, height: source.height * scale };
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function surface(ctx: Ctx, size: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  // Luz suave desde arriba a la izquierda.
  const light = ctx.createRadialGradient(size * 0.3, size * 0.2, 0, size * 0.3, size * 0.2, size * 0.95);
  light.addColorStop(0, 'rgba(255,255,255,0.22)');
  light.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, size, size);
}

function shadow(ctx: Ctx, size: number, strength = 1): void {
  ctx.shadowColor = `rgba(0,0,0,${0.35 * strength})`;
  ctx.shadowBlur = size * 0.04;
  ctx.shadowOffsetX = size * 0.012;
  ctx.shadowOffsetY = size * 0.025;
}

function noShadow(ctx: Ctx): void {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function drawImageIn(ctx: Ctx, source: Source, x: number, y: number, w: number, h: number, mode: 'cover' | 'contain'): void {
  const fit = fitBox(source, { width: w, height: h }, mode);
  ctx.drawImage(source.image, x + (w - fit.width) / 2, y + (h - fit.height) / 2, fit.width, fit.height);
}

/** Brillo de material: una franja clara en diagonal. */
function gloss(ctx: Ctx, x: number, y: number, w: number, h: number, strength: number): void {
  const sheen = ctx.createLinearGradient(x, y, x + w, y + h);
  sheen.addColorStop(0, `rgba(255,255,255,${0.35 * strength})`);
  sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.65, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, `rgba(0,0,0,${0.18 * strength})`);
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
}

export function paintMockup(ctx: Ctx, source: Source, scene: MockupScene): void {
  const { size } = scene;
  ctx.save();
  surface(ctx, size, scene.surface);
  switch (scene.kind) {
    case 'pin': {
      const r = size * 0.34;
      const cx = size / 2;
      const cy = size / 2;
      ctx.save();
      shadow(ctx, size, 1.2);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.02, 0, Math.PI * 2);
      ctx.fillStyle = '#D9D9D9';
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      drawImageIn(ctx, source, cx - r, cy - r, r * 2, r * 2, 'cover');
      // Abombado: claro arriba, oscuro en la orilla.
      const dome = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.05, cx, cy, r);
      dome.addColorStop(0, 'rgba(255,255,255,0.45)');
      dome.addColorStop(0.45, 'rgba(255,255,255,0.05)');
      dome.addColorStop(0.85, 'rgba(0,0,0,0.05)');
      dome.addColorStop(1, 'rgba(0,0,0,0.38)');
      ctx.fillStyle = dome;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
      break;
    }
    case 'card': {
      const h = size * 0.74;
      const w = h * (63 / 88);
      ctx.translate(size / 2, size / 2);
      // Una segunda carta detrás, como un mazo.
      ctx.save();
      ctx.rotate(0.14);
      shadow(ctx, size, 0.7);
      roundRect(ctx, -w / 2, -h / 2, w, h, w * 0.045);
      ctx.fillStyle = '#F2F2F2';
      ctx.fill();
      ctx.restore();
      ctx.rotate(-0.07);
      ctx.save();
      shadow(ctx, size);
      roundRect(ctx, -w / 2, -h / 2, w, h, w * 0.045);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();
      ctx.save();
      roundRect(ctx, -w / 2, -h / 2, w, h, w * 0.045);
      ctx.clip();
      drawImageIn(ctx, source, -w / 2, -h / 2, w, h, 'cover');
      gloss(ctx, -w / 2, -h / 2, w, h, 1);
      ctx.restore();
      break;
    }
    case 'sticker': {
      const box = size * 0.62;
      const fit = fitBox(source, { width: box, height: box }, 'contain');
      const border = size * 0.025;
      ctx.translate(size / 2, size / 2);
      ctx.rotate(-0.08);
      ctx.save();
      shadow(ctx, size, 0.8);
      roundRect(ctx, -fit.width / 2 - border, -fit.height / 2 - border, fit.width + border * 2, fit.height + border * 2, border * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();
      ctx.save();
      roundRect(ctx, -fit.width / 2, -fit.height / 2, fit.width, fit.height, border);
      ctx.clip();
      ctx.drawImage(source.image, -fit.width / 2, -fit.height / 2, fit.width, fit.height);
      gloss(ctx, -fit.width / 2, -fit.height / 2, fit.width, fit.height, 0.6);
      ctx.restore();
      // Esquina despegada.
      const x = fit.width / 2 + border;
      const y = fit.height / 2 + border;
      const peel = size * 0.07;
      ctx.beginPath();
      ctx.moveTo(x - peel, y);
      ctx.lineTo(x, y - peel);
      ctx.lineTo(x - peel * 0.9, y - peel * 0.9);
      ctx.closePath();
      ctx.fillStyle = '#EDEDED';
      ctx.fill();
      break;
    }
    case 'phone': {
      const h = size * 0.82;
      const w = h * 0.49;
      const x = (size - w) / 2;
      const y = (size - h) / 2;
      ctx.save();
      shadow(ctx, size, 1.2);
      roundRect(ctx, x, y, w, h, w * 0.14);
      ctx.fillStyle = '#111114';
      ctx.fill();
      ctx.restore();
      const inset = w * 0.035;
      ctx.save();
      roundRect(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, w * 0.11);
      ctx.clip();
      ctx.fillStyle = '#000000';
      ctx.fillRect(x, y, w, h);
      drawImageIn(ctx, source, x + inset, y + inset, w - inset * 2, h - inset * 2, 'cover');
      ctx.restore();
      // Isla de la cámara.
      roundRect(ctx, size / 2 - w * 0.14, y + inset * 2, w * 0.28, w * 0.075, w * 0.04);
      ctx.fillStyle = '#000000';
      ctx.fill();
      break;
    }
    case 'poster': {
      const box = size * 0.7;
      const fit = fitBox(source, { width: box, height: box }, 'contain');
      const frame = size * 0.018;
      const x = (size - fit.width) / 2;
      const y = size * 0.08 + (box - fit.height) / 2;
      ctx.save();
      shadow(ctx, size, 0.9);
      ctx.fillStyle = '#1A1A1A';
      ctx.fillRect(x - frame, y - frame, fit.width + frame * 2, fit.height + frame * 2);
      ctx.restore();
      ctx.drawImage(source.image, x, y, fit.width, fit.height);
      gloss(ctx, x, y, fit.width, fit.height, 0.5);
      // Piso.
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, size * 0.88, size, size * 0.12);
      break;
    }
  }
  ctx.restore();
}
