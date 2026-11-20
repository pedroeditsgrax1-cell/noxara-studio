// Medida de la máscara del modo foto. Aparte de matte.ts para que el pincel del editor no cargue
// el resto del recorte de fondo.

/** Lado mayor de la máscara del modo foto (el mismo que usa su pincel). */
export const EDITOR_MASK_SIDE = 2048;

/** Tamaño de la máscara del modo foto para una foto de esa proporción (ancho / alto). */
export function editorMaskSize(aspect: number): { width: number; height: number } {
  return aspect >= 1
    ? { width: EDITOR_MASK_SIDE, height: Math.max(1, Math.round(EDITOR_MASK_SIDE / aspect)) }
    : { width: Math.max(1, Math.round(EDITOR_MASK_SIDE * aspect)), height: EDITOR_MASK_SIDE };
}
