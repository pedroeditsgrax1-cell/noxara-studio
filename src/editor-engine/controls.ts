// Asas y marcos propios: acento y contratono, visibles sobre cualquier color de la página.
import { Control, FabricObject, InteractiveFabricObject, Textbox, controlsUtils } from 'fabric';
import { palette } from './palette';

const CORNER = 11;
const SIDE_LONG = 16;
const SIDE_SHORT = 7;
const ROTATE_RADIUS = 7;
/** Distancia (px de pantalla) del asa de giro sobre el borde superior. La barra flotante la evita. */
export const ROTATE_OFFSET = -30;

type Render = Control['render'];

/** Asa de esquina: cuadro con el corte diagonal de la marca. */
const renderCorner: Render = (ctx, left, top, _style, object) => {
  const half = CORNER / 2;
  const notch = CORNER / 3;
  ctx.save();
  ctx.translate(left, top);
  ctx.rotate((object.getTotalAngle() * Math.PI) / 180);
  ctx.beginPath();
  ctx.moveTo(-half, -half);
  ctx.lineTo(half, -half);
  ctx.lineTo(half, half - notch);
  ctx.lineTo(half - notch, half);
  ctx.lineTo(-half, half);
  ctx.closePath();
  ctx.fillStyle = palette.edge;
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

function renderSide(vertical: boolean): Render {
  return (ctx, left, top, _style, object) => {
    const width = vertical ? SIDE_SHORT : SIDE_LONG;
    const height = vertical ? SIDE_LONG : SIDE_SHORT;
    ctx.save();
    ctx.translate(left, top);
    ctx.rotate((object.getTotalAngle() * Math.PI) / 180);
    ctx.fillStyle = palette.edge;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-width / 2, -height / 2, width, height, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
}

const renderRotate: Render = (ctx, left, top) => {
  ctx.save();
  ctx.translate(left, top);
  ctx.beginPath();
  ctx.arc(0, 0, ROTATE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = palette.accent;
  ctx.strokeStyle = palette.edge;
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
};

/** Doble trazo: si la página oculta un tono, el otro sigue viéndose. */
function strokeBorders(this: InteractiveFabricObject, ctx: CanvasRenderingContext2D, size: { x: number; y: number }): void {
  const lineWidth = ctx.lineWidth;
  ctx.strokeStyle = palette.edge;
  ctx.lineWidth = lineWidth + 2;
  ctx.strokeRect(-size.x / 2, -size.y / 2, size.x, size.y);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = lineWidth;
  ctx.strokeRect(-size.x / 2, -size.y / 2, size.x, size.y);
}

function styled(controls: Record<string, Control>): Record<string, Control> {
  for (const [key, control] of Object.entries(controls)) {
    if (key === 'mtr') {
      control.render = renderRotate;
      control.offsetY = ROTATE_OFFSET;
      control.touchSizeX = 32;
      control.touchSizeY = 32;
    } else if (key === 'ml' || key === 'mr') {
      control.render = renderSide(true);
    } else if (key === 'mt' || key === 'mb') {
      control.render = renderSide(false);
    } else {
      control.render = renderCorner;
    }
  }
  return controls;
}

let installed = false;

/** Se instala una sola vez: afecta a todo objeto, también a la selección múltiple. */
export function installControls(): void {
  if (installed) return;
  installed = true;
  FabricObject.createControls = () => ({ controls: styled(controlsUtils.createObjectDefaultControls()) });
  Textbox.createControls = () => ({ controls: styled(controlsUtils.createTextboxDefaultControls()) });
  // Fabric copia estos valores en cada instancia: se cambian en el origen.
  Object.assign(InteractiveFabricObject.ownDefaults, {
    borderColor: palette.accent,
    borderScaleFactor: 2,
    borderOpacityWhenMoving: 0.7,
    transparentCorners: false,
    cornerSize: 14,
    touchCornerSize: 30,
  });
  FabricObject.prototype.strokeBorders = strokeBorders;
}
