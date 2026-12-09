// Zonas de un pin (versión 1.2.2). En un pin de máquina el papel es más grande que el botón: la
// orilla se dobla hacia atrás. Aquí se reconoce un marco redondo del tamaño de un papel de pin y
// se calcula qué parte se ve al frente y dónde va lo importante. Solo es una ayuda en pantalla:
// nunca se imprime ni se exporta.
import type { DocumentObject } from '../document/model';

export interface PinSize {
  /** Círculo de papel (corte), en mm. */
  paper: number;
  /** Lo que se ve al frente del botón, en mm. */
  face: number;
  /** Donde van caras, texto y logos sin riesgo, en mm. */
  safe: number;
}

/** Papeles de pin conocidos: 54–55 mm para botón de 44 mm, 70 mm para botón de 58 mm. */
export const PIN_SIZES: readonly PinSize[] = [
  { paper: 54, face: 44, safe: 40 },
  { paper: 55, face: 44, safe: 40 },
  { paper: 70, face: 58, safe: 54 },
];

/** Tolerancia al reconocer el tamaño del papel (mm). */
const TOLERANCE = 0.8;

export interface PinZone {
  id: string;
  /** Centro y radios, en píxeles del documento. */
  cx: number;
  cy: number;
  faceRadius: number;
  safeRadius: number;
  size: PinSize;
}

export function pinSizeFor(diameterMm: number): PinSize | null {
  return PIN_SIZES.find((size) => Math.abs(size.paper - diameterMm) <= TOLERANCE) ?? null;
}

/** Zonas de los pines de una página: marcos redondos (de primer nivel) del tamaño de un papel de pin. */
export function pinZones(objects: readonly DocumentObject[], dpi: number): PinZone[] {
  const pxPerMm = dpi / 25.4;
  const zones: PinZone[] = [];
  for (const object of objects) {
    if (object.type !== 'frame' || object.shape !== 'circle' || !object.visible) continue;
    if (Math.abs(object.width - object.height) > pxPerMm * 0.5) continue;
    const size = pinSizeFor(object.width / pxPerMm);
    if (!size) continue;
    zones.push({
      id: object.id,
      cx: object.x + object.width / 2,
      cy: object.y + object.height / 2,
      faceRadius: (size.face / 2) * pxPerMm,
      safeRadius: (size.safe / 2) * pxPerMm,
      size,
    });
  }
  return zones;
}
