// Colores vigentes de las ayudas del lienzo. Quien dibuja los lee en cada cuadro, así que
// cambiarlos basta para que el siguiente repintado use el tema nuevo.
import { InteractiveFabricObject } from 'fabric';
import { stageColors, type StageColors } from '../theme/stage-colors';
import { DEFAULT_THEME_ID, getTheme } from '../theme/themes';

export const palette: StageColors = stageColors(getTheme(DEFAULT_THEME_ID));

export function setPalette(colors: StageColors): void {
  Object.assign(palette, colors);
  // Fabric copia este valor en cada objeto nuevo: se cambia en el origen.
  InteractiveFabricObject.ownDefaults.borderColor = colors.accent;
}
