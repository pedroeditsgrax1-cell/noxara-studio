// Motor de relleno clásico (sin IA): síntesis por parches en varias escalas.
import { classicFill, classicWorkSize, type FillEngine } from './job';
import { patchMatchFill } from './patchmatch';

export const classicEngine: FillEngine = {
  workSize: classicWorkSize,
  // Contexto de media zona a cada lado: la síntesis copia de lo que ve alrededor. Con la zona
  // entera (1) un texto ancho sobre un paisaje veía media foto y copiaba trozos lejanos (cielo,
  // otra marca) dentro del hueco; con 0,5 el error medido bajó de 35 a 11 (mejora, bloque 1).
  context: 0.5,
  square: false,
  fill: (image, hole, hooks) => classicFill(image, hole, hooks, (working, mask, alpha) => patchMatchFill(working, mask, { seed: 1, alpha })),
};
