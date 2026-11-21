// Mejora, bloque 8: dónde va la tarjeta del recorrido guiado.
import { describe, expect, it } from 'vitest';
import { placeCard, splitTargets } from './tour-place';

const card = { width: 320, height: 180 };
const desk = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const inside = (place: { left: number; top: number }, view: { width: number; height: number }) =>
  place.left >= 0 && place.top >= 0 && place.left + card.width <= view.width && place.top + card.height <= view.height;
const overlaps = (place: { left: number; top: number }, box: { left: number; top: number; width: number; height: number }) =>
  place.left < box.left + box.width && place.left + card.width > box.left && place.top < box.top + box.height && place.top + card.height > box.top;

describe('tarjeta del recorrido', () => {
  it('debajo del botón si cabe, arriba si no, y al lado si tampoco', () => {
    const top = { left: 1300, top: 10, width: 40, height: 36 };
    const below = placeCard(top, card, desk);
    expect(below.side).toBe('below');
    expect(inside(below, desk) && !overlaps(below, top)).toBe(true);
    const bottom = { left: 600, top: 820, width: 80, height: 40 };
    const above = placeCard(bottom, card, desk);
    expect(above.side).toBe('above');
    expect(inside(above, desk) && !overlaps(above, bottom)).toBe(true);
    const tall = { left: 0, top: 0, width: 72, height: 900 };
    const right = placeCard(tall, card, desk);
    expect(right.side).toBe('right');
    expect(inside(right, desk) && !overlaps(right, tall)).toBe(true);
  });

  it('si el botón ocupa casi toda la pantalla, en una esquina sin salirse', () => {
    const place = placeCard({ left: 0, top: 0, width: 1440, height: 900 }, card, desk);
    expect(place.side).toBe('overlap');
    expect(inside(place, desk)).toBe(true);
  });

  it('sin botón, en el centro', () => {
    const place = placeCard(null, card, desk);
    expect(place.side).toBe('center');
    expect(Math.round(place.left)).toBe(560);
  });

  it('en el celular, hoja abajo; arriba si el botón está abajo', () => {
    const narrow = { width: 366, height: 180 };
    const a = placeCard({ left: 10, top: 60, width: 40, height: 40 }, narrow, phone);
    expect(a.side).toBe('sheet-bottom');
    expect(a.top + narrow.height).toBeLessThanOrEqual(phone.height);
    const b = placeCard({ left: 10, top: 790, width: 40, height: 40 }, narrow, phone);
    expect(b.side).toBe('sheet-top');
    expect(b.top).toBeLessThan(790 - narrow.height);
  });

  it('separa los selectores en orden de preferencia sin romper comillas', () => {
    expect(splitTargets('[data-guia="a"], [data-guia="b"]')).toEqual(['[data-guia="a"]', '[data-guia="b"]']);
    expect(splitTargets('a[href="/x,y"]')).toEqual(['a[href="/x,y"]']);
    expect(splitTargets('')).toEqual([]);
  });
});
