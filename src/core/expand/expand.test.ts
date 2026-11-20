// Expandir imagen: márgenes, lienzo de trabajo, orden de teselas y el trabajo completo.
import { describe, expect, it } from 'vitest';
import type { RGBAImage } from '../photo/pipeline';
import { classicFill, RetouchCancelled } from '../retouch/job';
import { boxAfterCrop } from '../upscale/carry';
import { patchMatchFill } from '../retouch/patchmatch';
import { composeExpanded, runExpand, workCanvas, type ExpandEngine } from './job';
import { cleanMargins, expandedSize, expandIssues, expandSchedule, expandTiles, expandWork, marginsForAspect, marginsForPercent, ringDistance, tileCount } from './plan';

function image(width: number, height: number, pixel: (x: number, y: number) => [number, number, number, number]): RGBAImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set(pixel(x, y), (y * width + x) * 4);
  return { width, height, data };
}

/** Motor de prueba: cada píxel del hueco toma el color conocido más cercano de su fila (o columna). */
const nearestEngine = (tile: number, calls: { holes: number[] } = { holes: [] }): ExpandEngine => ({
  tile,
  fill: async (crop, hole) => {
    calls.holes.push(hole.reduce((sum, value) => sum + value, 0));
    const out = new Uint8ClampedArray(crop.data);
    for (let y = 0; y < crop.height; y += 1) {
      for (let x = 0; x < crop.width; x += 1) {
        if (!hole[y * crop.width + x]) continue;
        let best = -1;
        let distance = Number.POSITIVE_INFINITY;
        // Primero en su fila; solo si la fila no tiene nada conocido, en su columna.
        for (let k = 0; k < crop.width; k += 1) if (!hole[y * crop.width + k] && Math.abs(k - x) < distance) [best, distance] = [y * crop.width + k, Math.abs(k - x)];
        if (best < 0) for (let k = 0; k < crop.height; k += 1) if (!hole[k * crop.width + x] && Math.abs(k - y) < distance) [best, distance] = [k * crop.width + x, Math.abs(k - y)];
        if (best >= 0) out.set(crop.data.subarray(best * 4, best * 4 + 4), (y * crop.width + x) * 4);
      }
    }
    return { width: crop.width, height: crop.height, data: out };
  },
});

describe('expandir: márgenes y límites', () => {
  it('calcula el tamaño final y limpia los márgenes', () => {
    expect(expandedSize({ width: 800, height: 600 }, { left: 100, top: 0, right: 50, bottom: 20 })).toEqual({ width: 950, height: 620 });
    expect(cleanMargins({ left: -5, top: 2.6, right: Number.NaN, bottom: 10 })).toEqual({ left: 0, top: 3, right: 0, bottom: 10 });
  });

  it('llega a una proporción agrandando lo justo y repartiendo por igual', () => {
    expect(marginsForAspect({ width: 1000, height: 500 }, 1)).toEqual({ left: 0, right: 0, top: 250, bottom: 250 });
    expect(marginsForAspect({ width: 1000, height: 1000 }, 16 / 9)).toEqual({ left: 389, right: 389, top: 0, bottom: 0 });
    expect(marginsForAspect({ width: 1001, height: 1000 }, 16 / 9)).toEqual({ left: 388, right: 389, top: 0, bottom: 0 });
    const vertical = marginsForAspect({ width: 1080, height: 1080 }, 9 / 16);
    expect(expandedSize({ width: 1080, height: 1080 }, vertical)).toEqual({ width: 1080, height: 1920 });
    expect(marginsForAspect({ width: 400, height: 300 }, 4 / 3)).toEqual({ left: 0, right: 0, top: 0, bottom: 0 });
    expect(marginsForPercent({ width: 1000, height: 500 }, 25)).toEqual({ left: 125, right: 125, top: 62, bottom: 63 });
  });

  it('avisa si no hay nada que añadir o si pasa de los límites', () => {
    expect(expandIssues({ width: 100, height: 100 }, { left: 0, top: 0, right: 0, bottom: 0 })).toEqual(['none']);
    expect(expandIssues({ width: 100, height: 100 }, { left: 10, top: 0, right: 0, bottom: 0 })).toEqual([]);
    expect(expandIssues({ width: 8000, height: 4000 }, { left: 200, top: 0, right: 0, bottom: 0 })).toContain('side');
    expect(expandIssues({ width: 6000, height: 6000 }, { left: 0, top: 0, right: 0, bottom: 10 })).toContain('pixels');
  });
});

describe('expandir: lienzo de trabajo y teselas', () => {
  it('reduce el lienzo a 2048 px de lado como máximo y deja la foto en su sitio', () => {
    const work = expandWork({ width: 3000, height: 2000 }, { left: 500, top: 0, right: 500, bottom: 0 });
    expect(work.scale).toBeCloseTo(2048 / 4000, 6);
    expect(work.size.width).toBe(2048);
    expect(work.inner.x).toBe(256);
    expect(work.inner.width).toBe(1536);
    const same = expandWork({ width: 600, height: 400 }, { left: 0, top: 100, right: 0, bottom: 100 });
    expect(same).toMatchObject({ scale: 1, size: { width: 600, height: 600 }, inner: { x: 0, y: 100, width: 600, height: 400 } });
  });

  it('las teselas cubren todo lo nuevo, empiezan junto a la foto y van hacia fuera', () => {
    const work = expandWork({ width: 1200, height: 800 }, { left: 300, top: 200, right: 300, bottom: 200 });
    const tiles = expandTiles(work.size, work.inner, 512);
    const covered = new Uint8Array(work.size.width * work.size.height);
    for (const t of tiles) for (let y = t.y; y < t.y + t.height; y += 1) for (let x = t.x; x < t.x + t.width; x += 1) covered[y * work.size.width + x] = 1;
    let uncovered = 0;
    for (let y = 0; y < work.size.height; y += 1)
      for (let x = 0; x < work.size.width; x += 1) {
        const inside = x >= work.inner.x && x < work.inner.x + work.inner.width && y >= work.inner.y && y < work.inner.y + work.inner.height;
        if (!inside && !covered[y * work.size.width + x]) uncovered += 1;
      }
    expect(uncovered).toBe(0);
    const gap = (t: { x: number; y: number; width: number; height: number }) =>
      Math.hypot(Math.max(0, work.inner.x - (t.x + t.width), t.x - (work.inner.x + work.inner.width)), Math.max(0, work.inner.y - (t.y + t.height), t.y - (work.inner.y + work.inner.height)));
    expect(gap(tiles[0]!)).toBe(0);
    for (let i = 1; i < tiles.length; i += 1) expect(gap(tiles[i]!)).toBeGreaterThanOrEqual(gap(tiles[i - 1]!));
    // Lo que se estima es el calendario por franjas (como mucho 3 pasadas).
    const count = tileCount({ width: 1200, height: 800 }, { left: 300, top: 200, right: 300, bottom: 200 });
    expect(count).toBe(expandSchedule(work.size, work.inner).length);
    expect(count).toBeLessThanOrEqual(tiles.length * 3);
  });

  it('por franjas: cada pasada conserva lo cercano y la última, el resto', () => {
    const work = expandWork({ width: 800, height: 600 }, { left: 200, top: 0, right: 200, bottom: 0 });
    const schedule = expandSchedule(work.size, work.inner, 512, 128);
    expect(Math.max(...schedule.map((s) => s.pass))).toBe(2);
    expect(schedule.filter((s) => s.pass === 1).every((s) => s.reach === 128)).toBe(true);
    expect(schedule.filter((s) => s.pass === 2).every((s) => s.reach === Number.POSITIVE_INFINITY)).toBe(true);
    for (let i = 1; i < schedule.length; i += 1) expect(schedule[i]!.pass).toBeGreaterThanOrEqual(schedule[i - 1]!.pass);
    expect(ringDistance(199, 10, work.inner)).toBe(1);
    expect(ringDistance(200, 10, work.inner)).toBe(0);
    expect(ringDistance(1100, 300, work.inner)).toBe(101);
    // Sin franjas (una sola pasada), cada tesela una vez.
    expect(expandSchedule(work.size, work.inner, 512, 10_000).length).toBe(expandTiles(work.size, work.inner, 512).length);
  });

  it('por franjas, el motor ve en la segunda pasada lo que conservó la primera', async () => {
    const photo = image(256, 64, (_, y) => [y * 3, 100, 50, 255]);
    const holes: number[] = [];
    const out = await runExpand(photo, { left: 0, top: 0, right: 160, bottom: 0 }, nearestEngine(64, { holes }), {}, undefined, 32);
    expect(out.image.width).toBe(416);
    // Hubo varias pasadas y ninguna llamada sin hueco.
    const work = expandWork(photo, { left: 0, top: 0, right: 160, bottom: 0 });
    expect(Math.max(...expandSchedule(work.size, work.inner, 64, 32).map((s) => s.pass))).toBe(3);
    expect(holes.every((h) => h > 0)).toBe(true);
    let wrong = 0;
    for (let y = 0; y < 64; y += 1) for (let x = 256; x < 416; x += 1) if (out.image.data[(y * 416 + x) * 4] !== y * 3) wrong += 1;
    expect(wrong).toBe(0);
  });

  it('el lienzo de trabajo empieza repitiendo el borde y marca lo conocido', () => {
    const photo = image(4, 2, (x) => [x * 60, 0, 0, 255]);
    const work = expandWork(photo, { left: 2, top: 1, right: 1, bottom: 0 });
    const { canvas, known } = workCanvas(photo, work);
    expect(canvas.width).toBe(7);
    expect(canvas.data[0]).toBe(0);
    expect(canvas.data[6 * 4]).toBe(180);
    expect(known[0]).toBe(0);
    expect(known[1 * 7 + 2]).toBe(1);
  });
});

describe('expandir: trabajo completo', () => {
  // Filas de colores distintos y constantes: al extender a los lados, lo correcto es repetir la fila.
  const rows = (width: number, height: number) => image(width, height, (_, y) => [(y * 37) % 256, (y * 11) % 256, 200, 255]);

  it('reconstruye lo nuevo, deja la foto idéntica y no pasa dos veces por lo ya hecho', async () => {
    const photo = rows(300, 200);
    const calls = { holes: [] as number[] };
    const out = await runExpand(photo, { left: 150, top: 0, right: 250, bottom: 0 }, nearestEngine(128, calls));
    expect(out.image.width).toBe(700);
    expect(out.image.height).toBe(200);
    for (const holes of calls.holes) expect(holes).toBeGreaterThan(0);
    let wrong = 0;
    for (let y = 0; y < 200; y += 1)
      for (let x = 0; x < 700; x += 1) {
        const i = (y * 700 + x) * 4;
        const expected = [(y * 37) % 256, (y * 11) % 256, 200, 255];
        if ([0, 1, 2, 3].some((ch) => out.image.data[i + ch] !== expected[ch])) wrong += 1;
      }
    expect(wrong).toBe(0);
  });

  it('con el lienzo reducido la foto sigue idéntica y lo nuevo queda muy cerca', async () => {
    const photo = image(400, 300, (x, y) => [100 + (y % 50), 80, 60 + (x % 3), 255]);
    const margins = { left: 0, top: 120, right: 0, bottom: 180 };
    const out = await runExpand(photo, margins, nearestEngine(64), {}, 256);
    expect(out.work.scale).toBeLessThan(1);
    let changed = 0;
    for (let y = 0; y < 300; y += 1)
      for (let x = 0; x < 400; x += 1) {
        const a = ((y + 120) * 400 + x) * 4;
        const b = (y * 400 + x) * 4;
        for (let ch = 0; ch < 4; ch += 1) if (out.image.data[a + ch] !== photo.data[b + ch]) changed += 1;
      }
    expect(changed).toBe(0);
    // Todo opaco: no quedan huecos.
    let holes = 0;
    for (let i = 3; i < out.image.data.length; i += 4) if (out.image.data[i] !== 255) holes += 1;
    expect(holes).toBe(0);
  });

  it('se puede cancelar entre teselas', async () => {
    let calls = 0;
    const engine = nearestEngine(64);
    const counting: ExpandEngine = { ...engine, fill: async (crop, hole, hooks) => ((calls += 1), engine.fill(crop, hole, hooks)) };
    await expect(runExpand(rows(200, 100), { left: 200, top: 0, right: 200, bottom: 0 }, counting, { isCancelled: () => calls >= 1 })).rejects.toBeInstanceOf(RetouchCancelled);
    expect(calls).toBe(1);
  });

  it('el relleno clásico extiende una textura sin dejarla plana', async () => {
    const stripes = image(160, 120, (x, y) => (Math.floor((x + y) / 6) % 2 ? [220, 200, 60, 255] : [40, 60, 160, 255]));
    const classic: ExpandEngine = {
      tile: 96,
      fill: (crop, hole, hooks) => classicFill(crop, hole, hooks, (working, mask, alpha) => patchMatchFill(working, mask, { seed: 1, alpha })),
    };
    const out = await runExpand(stripes, { left: 0, top: 0, right: 80, bottom: 0 }, classic);
    // En lo nuevo hay de los dos colores de las franjas, no un color medio.
    let bright = 0;
    let dark = 0;
    let mid = 0;
    for (let y = 0; y < 120; y += 1)
      for (let x = 170; x < 240; x += 1) {
        const r = out.image.data[(y * 240 + x) * 4] as number;
        if (r > 180) bright += 1;
        else if (r < 80) dark += 1;
        else mid += 1;
      }
    expect(bright).toBeGreaterThan(1500);
    expect(dark).toBeGreaterThan(1500);
    expect(mid).toBeLessThan((bright + dark) / 4);
    // La foto, idéntica.
    expect(out.image.data[(10 * 240 + 10) * 4]).toBe(stripes.data[(10 * 160 + 10) * 4]);
  });

  it('al aplicar en el diseño, la caja crece hacia los lados y la foto de antes no se mueve', () => {
    const box = { x: 100, y: 100, width: 200, height: 150, rotation: 0, fit: 'cover' as const };
    const source = { width: 800, height: 600 };
    const margins = { left: 200, top: 0, right: 0, bottom: 300 };
    const size = expandedSize(source, margins);
    const next = boxAfterCrop(box, source, null, null, { x: -margins.left, y: -margins.top, width: size.width, height: size.height }, size);
    // 0,25 unidades del documento por píxel: 200 px a la izquierda son 50 y 300 abajo, 75.
    expect(next).toEqual({ x: 50, y: 100, width: 250, height: 225 });
    // Girada 90°, la foto de antes sigue en su sitio: su centro rotado coincide.
    const turned = boxAfterCrop({ ...box, rotation: 90 }, source, null, null, { x: -200, y: 0, width: 1000, height: 600 }, { width: 1000, height: 600 });
    expect(turned.width).toBe(250);
    expect(turned.height).toBe(150);
    // Centro nuevo: el viejo (200, 175) desplazado 25 hacia la «izquierda» de la foto, que girada es hacia arriba.
    expect((turned.x as number) + 125).toBeCloseTo(200, 6);
    expect((turned.y as number) + 75).toBeCloseTo(150, 6);
  });

  it('juntar a tamaño real respeta el original píxel a píxel', () => {
    const photo = rows(10, 6);
    const margins = { left: 3, top: 2, right: 1, bottom: 0 };
    const work = expandWork(photo, margins);
    const { canvas } = workCanvas(photo, work);
    const out = composeExpanded(photo, margins, canvas, work);
    expect(out.width).toBe(14);
    expect([...out.data.subarray((2 * 14 + 3) * 4, (2 * 14 + 3) * 4 + 4)]).toEqual([...photo.data.subarray(0, 4)]);
  });
});
