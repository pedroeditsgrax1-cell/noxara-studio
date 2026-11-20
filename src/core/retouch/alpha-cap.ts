// Tope del alfa rellenado (mejora, bloque 1). Con transparencia, un hueco que pisa el borde
// difuminado de un sujeto podía rellenarse alargando ese borde como una gota opaca que no estaba.
// Regla: dentro del hueco, ningún píxel puede quedar más opaco que lo más opaco que se ve en el
// borde del hueco a su alrededor (el más cercano). Donde el hueco toca algo opaco, el tope es
// opaco y no cambia nada; donde solo toca lo transparente o un borde tenue, el relleno tampoco
// puede pasar de ahí, y lo tenue se apaga en 16 píxeles hacia dentro. Se calcula en una rejilla
// reducida (como mucho 256 celdas por lado).

const GRID = 256;
/** Desde este alfa el borde cuenta como opaco y el tope no se apaga. */
const OPAQUE = 200;
/** Píxeles (del recorte de trabajo) en que un borde tenue se apaga hacia dentro del hueco. */
const FADE_PX = 16;

/**
 * Baja el alfa de los píxeles del hueco hasta su tope. `data` es RGBA sin premultiplicar (se
 * cambia en el sitio); `hole` marca el hueco con 1. Devuelve cuántos píxeles se bajaron.
 */
export function capHoleAlpha(data: Uint8ClampedArray, hole: Uint8Array, width: number, height: number): number {
  const cell = Math.max(1, Math.ceil(Math.max(width, height) / GRID));
  const cw = Math.ceil(width / cell);
  const ch = Math.ceil(height / cell);
  // Alfa máximo de lo conocido en cada celda; −1 si la celda es toda hueco.
  let value = new Int16Array(cw * ch).fill(-1);
  let pending = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      if (hole[p]) continue;
      const c = Math.floor(y / cell) * cw + Math.floor(x / cell);
      const a = data[p * 4 + 3] as number;
      if (a > (value[c] as number)) value[c] = a;
    }
  }
  for (let c = 0; c < value.length; c += 1) if ((value[c] as number) < 0) pending += 1;
  if (pending === value.length) return 0;
  // Dilatación por capas: cada celda vacía toma el máximo de sus vecinas ya resueltas. Se anota
  // en qué vuelta se resolvió: es su distancia (en celdas) al borde del hueco.
  const depth = new Int16Array(cw * ch);
  let round = 0;
  while (pending > 0) {
    round += 1;
    const next = new Int16Array(value);
    let solved = 0;
    for (let y = 0; y < ch; y += 1) {
      for (let x = 0; x < cw; x += 1) {
        const c = y * cw + x;
        if ((value[c] as number) >= 0) continue;
        let best = -1;
        for (let dy = -1; dy <= 1; dy += 1) {
          const ny = y + dy;
          if (ny < 0 || ny >= ch) continue;
          for (let dx = -1; dx <= 1; dx += 1) {
            const nx = x + dx;
            if (nx < 0 || nx >= cw) continue;
            const v = value[ny * cw + nx] as number;
            if (v > best) best = v;
          }
        }
        if (best >= 0) {
          next[c] = best;
          depth[c] = round;
          solved += 1;
        }
      }
    }
    value = next;
    pending -= solved;
    if (solved === 0) break;
  }
  // Una vuelta más de máximo: el tope no corta un borde que cae entre dos celdas.
  const relaxed = new Int16Array(value);
  for (let y = 0; y < ch; y += 1) {
    for (let x = 0; x < cw; x += 1) {
      let best = value[y * cw + x] as number;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= ch) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          if (nx >= 0 && nx < cw) best = Math.max(best, value[ny * cw + nx] as number);
        }
      }
      // Lo tenue (un borde difuminado, una sombra) no se extiende hacia dentro: se apaga en unos
      // píxeles. Lo opaco sí sigue entero (una textura que el hueco corta por la mitad).
      const away = (depth[y * cw + x] as number) * cell;
      relaxed[y * cw + x] = best >= OPAQUE ? best : Math.round(best * Math.max(0, 1 - away / FADE_PX));
    }
  }
  let lowered = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      if (!hole[p]) continue;
      const cap = Math.max(0, relaxed[Math.floor(y / cell) * cw + Math.floor(x / cell)] as number);
      if ((data[p * 4 + 3] as number) > cap) {
        data[p * 4 + 3] = cap;
        lowered += 1;
      }
    }
  }
  return lowered;
}
