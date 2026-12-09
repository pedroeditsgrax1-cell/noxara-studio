// Ropa clásica de Roblox (versión 1.2.2, etapa 3). Camisas y pantalones usan la misma hoja de
// 585 × 559 px: el torso arriba y los dos brazos (o piernas) abajo, cada cara en su recuadro.
// Medidas por cara según la documentación de Roblox: 128 × 128 (frente y espalda), 64 × 128
// (lados), 128 × 64 (arriba y abajo del torso) y 64 × 64 (arriba y abajo de brazos y piernas).
// Puro: el editor lo usa para dibujar la guía (que nunca se exporta).

export const CLOTHING_SIZE = { width: 585, height: 559 } as const;

export interface ClothingRegion {
  /** Parte del cuerpo: torso, brazo o pierna. */
  part: 'torso' | 'derecho' | 'izquierdo';
  /** Cara: F frente, B espalda, L/R lados, U arriba, D abajo. */
  face: 'F' | 'B' | 'L' | 'R' | 'U' | 'D';
  x: number;
  y: number;
  width: number;
  height: number;
}

const torso: ClothingRegion[] = [
  { part: 'torso', face: 'U', x: 231, y: 8, width: 128, height: 64 },
  { part: 'torso', face: 'R', x: 165, y: 74, width: 64, height: 128 },
  { part: 'torso', face: 'F', x: 231, y: 74, width: 128, height: 128 },
  { part: 'torso', face: 'L', x: 361, y: 74, width: 64, height: 128 },
  { part: 'torso', face: 'B', x: 427, y: 74, width: 128, height: 128 },
  { part: 'torso', face: 'D', x: 231, y: 204, width: 128, height: 64 },
];

function limb(part: 'derecho' | 'izquierdo', faces: ClothingRegion['face'][], left: number, capX: number): ClothingRegion[] {
  return [
    { part, face: 'U', x: capX, y: 289, width: 64, height: 64 },
    ...faces.map((face, index) => ({ part, face, x: left + index * 66, y: 355, width: 64, height: 128 })),
    { part, face: 'D', x: capX, y: 485, width: 64, height: 64 },
  ];
}

/** Recuadros de la hoja de ropa clásica (camisa o pantalón). */
export const CLOTHING_REGIONS: readonly ClothingRegion[] = [
  ...torso,
  // Brazo (o pierna) derecho a la izquierda de la hoja y el izquierdo a la derecha, como en la plantilla de Roblox.
  ...limb('derecho', ['L', 'B', 'R', 'F'], 19, 217),
  ...limb('izquierdo', ['F', 'L', 'B', 'R'], 308, 308),
];

/** ¿El documento tiene el tamaño de la hoja de ropa clásica? */
export function isClothingSheet(doc: { width: number; height: number }): boolean {
  return doc.width === CLOTHING_SIZE.width && doc.height === CLOTHING_SIZE.height;
}
