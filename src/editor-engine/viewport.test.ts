import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, MIN_ZOOM, centeredViewport, clampZoom, fitViewport, rulerStep, rulerTicks, stepZoom, toDocument, toScreen, zoomAt } from './viewport';

describe('encuadre', () => {
  it('ajusta al lado que limita y centra la página', () => {
    const view = fitViewport({ width: 1000, height: 1000 }, { width: 1200, height: 600 }, 50);
    expect(view.zoom).toBe(0.5);
    expect(view.panX).toBe(350);
    expect(view.panY).toBe(50);
  });

  it('una página enorme sigue cabiendo', () => {
    const view = fitViewport({ width: 16000, height: 16000 }, { width: 400, height: 400 }, 0);
    expect(view.zoom).toBe(0.025);
  });

  it('el zoom tiene límites', () => {
    expect(clampZoom(1000)).toBe(MAX_ZOOM);
    expect(clampZoom(0)).toBe(MIN_ZOOM);
  });
});

describe('zoom a un punto', () => {
  it('deja quieto el punto bajo el cursor', () => {
    const view = centeredViewport({ width: 1000, height: 1000 }, { width: 800, height: 600 }, 0.5);
    const point = { x: 300, y: 200 };
    const before = { x: toDocument(point.x, view.panX, view.zoom), y: toDocument(point.y, view.panY, view.zoom) };
    const zoomed = zoomAt(view, 2, point);
    expect(toScreen(before.x, zoomed.panX, zoomed.zoom)).toBeCloseTo(point.x);
    expect(toScreen(before.y, zoomed.panY, zoomed.zoom)).toBeCloseTo(point.y);
  });

  it('los botones suben y bajan por escalones', () => {
    expect(stepZoom(1, 1)).toBe(1.25);
    expect(stepZoom(1, -1)).toBe(0.75);
    expect(stepZoom(0.8, 1)).toBe(1);
    expect(stepZoom(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
    expect(stepZoom(0.03, -1)).toBe(MIN_ZOOM);
  });
});

describe('reglas', () => {
  it('elige pasos redondos según el zoom', () => {
    expect(rulerStep(1)).toBe(100);
    expect(rulerStep(0.5)).toBe(200);
    expect(rulerStep(10)).toBe(10);
  });

  it('las marcas coinciden con el documento y empiezan antes de lo visible', () => {
    const { ticks, step } = rulerTicks(150, 0.5, 600);
    expect(step).toBe(200);
    const zero = ticks.find((tick) => tick.value === 0);
    expect(zero?.offset).toBe(150);
    expect(ticks[0]?.offset).toBeLessThanOrEqual(0);
    expect(ticks[ticks.length - 1]?.offset).toBeLessThanOrEqual(600);
  });
});
