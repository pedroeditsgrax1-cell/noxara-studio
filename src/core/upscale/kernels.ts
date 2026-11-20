// Núcleos de remuestreo clásicos (sin IA). Cada uno da el peso de un píxel de origen según su
// distancia, en píxeles, al punto que se reconstruye. Referencias: interpolación bicúbica de
// Keys (1981) con a = −0,5, y Lanczos con a = 3 (sinc(x)·sinc(x/3) para |x| < 3).

export const RESAMPLE_METHODS = ['nearest', 'bilinear', 'bicubic', 'lanczos'] as const;
export type ResampleMethod = (typeof RESAMPLE_METHODS)[number];

export interface Kernel {
  /** Distancia a partir de la cual el peso es 0. */
  radius: number;
  weight: (x: number) => number;
}

function sinc(x: number): number {
  if (x === 0) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

/** Lineal: el triángulo. Interpola entre los dos vecinos. */
export const BILINEAR: Kernel = {
  radius: 1,
  weight: (x) => {
    const d = Math.abs(x);
    return d < 1 ? 1 - d : 0;
  },
};

/** Bicúbica de Keys con a = −0,5: pasa por los puntos y conserva la pendiente. */
const KEYS_A = -0.5;
export const BICUBIC: Kernel = {
  radius: 2,
  weight: (x) => {
    const d = Math.abs(x);
    if (d < 1) return (KEYS_A + 2) * d ** 3 - (KEYS_A + 3) * d ** 2 + 1;
    if (d < 2) return KEYS_A * d ** 3 - 5 * KEYS_A * d ** 2 + 8 * KEYS_A * d - 4 * KEYS_A;
    return 0;
  },
};

/** Lanczos con a = 3: el más nítido de los clásicos; puede crear un halo leve en bordes duros. */
const LANCZOS_A = 3;
export const LANCZOS3: Kernel = {
  radius: LANCZOS_A,
  weight: (x) => {
    const d = Math.abs(x);
    return d < LANCZOS_A ? sinc(d) * sinc(d / LANCZOS_A) : 0;
  },
};

/** El vecino más cercano no se pondera: copia el píxel que cae debajo (ver resample.ts). */
export const KERNELS: Record<Exclude<ResampleMethod, 'nearest'>, Kernel> = {
  bilinear: BILINEAR,
  bicubic: BICUBIC,
  lanczos: LANCZOS3,
};
