// Límites seguros, validación y estimaciones.
import { describe, expect, it } from 'vitest';
import { estimateMemory, estimateSeconds, memoryRisk, upscaleIssues, UPSCALE_LIMITS } from './limits';
import { defaultSettings, planFor, type UpscaleSettings } from './plan';

const settings = (patch: Partial<UpscaleSettings>): UpscaleSettings => ({ ...defaultSettings(), ...patch });
const custom = (width: number, height: number) => ({ kind: 'custom' as const, width, height, keepRatio: false });
const MB = 1024 * 1024;

describe('límites', () => {
  it('1024 × 1024 a 4x se puede, con IA también', () => {
    const source = { width: 1024, height: 1024 };
    expect(upscaleIssues(source, settings({ size: { kind: 'multiplier', factor: 4 } }))).toEqual([]);
    expect(upscaleIssues(source, settings({ size: { kind: 'multiplier', factor: 4 }, method: 'ai' }))).toEqual([]);
  });

  it('frena lo que pasa de 32 MP o de 16 384 px de lado', () => {
    expect(upscaleIssues({ width: 4096, height: 4096 }, settings({ size: { kind: 'multiplier', factor: 2 } }))).toEqual(['pixels']);
    expect(upscaleIssues({ width: 100, height: 10 }, settings({ size: custom(20000, 2000) }))).toEqual(['side', 'pixels']);
    expect(upscaleIssues({ width: 100, height: 10 }, settings({ size: custom(17000, 1700) }))).toEqual(['side']);
    expect(upscaleIssues({ width: 8000, height: 6000 }, settings({ size: { kind: 'multiplier', factor: 1.5 } }))).toEqual(['source', 'pixels']);
  });

  it('medidas inválidas y proporción sin elegir', () => {
    expect(upscaleIssues({ width: 100, height: 100 }, settings({ size: custom(0, 100) }))).toEqual(['invalid']);
    expect(upscaleIssues({ width: 100, height: 100 }, settings({ size: custom(Number.NaN, 100) }))).toEqual(['invalid']);
    expect(upscaleIssues({ width: 100, height: 50 }, settings({ size: custom(300, 300) }))).toEqual(['fit']);
    expect(upscaleIssues({ width: 100, height: 50 }, settings({ size: custom(300, 300), fit: 'crop' }))).toEqual([]);
  });

  it('la IA no reduce y no pasa de 2 MP de entrada', () => {
    expect(upscaleIssues({ width: 1000, height: 1000 }, settings({ size: custom(500, 500), method: 'ai' }))).toEqual(['ai-reduce']);
    expect(upscaleIssues({ width: 1600, height: 1600 }, settings({ size: { kind: 'multiplier', factor: 1.5 }, method: 'ai' }))).toEqual(['ai-size']);
    expect(UPSCALE_LIMITS.aiMaxRegionPixels).toBe(2_097_152);
  });

  it('con IA a 1x restaura: no es «sin cambios» y la imagen sigue a su tamaño (Etapa 7)', () => {
    const source = { width: 640, height: 480 };
    const one = settings({ size: { kind: 'multiplier', factor: 1 }, method: 'ai' });
    expect(upscaleIssues(source, one)).toEqual([]);
    expect(planFor(source, one)).toMatchObject({ width: 640, height: 480, crop: null, place: null, moved: false });
    // Sin IA, 1x sin recorte sigue sin cambiar nada.
    expect(upscaleIssues(source, { ...one, method: 'lanczos' })).toEqual(['same']);
    // Y la IA a 1x también respeta el límite de 2 MP.
    expect(upscaleIssues({ width: 1600, height: 1600 }, one)).toEqual(['ai-size']);
  });

  it('al recortar, la IA solo cuenta la zona que usa', () => {
    // 3000 × 1000 recortado a un cuadrado: la zona es de 1016 × 1000, por debajo de 2 MP.
    expect(upscaleIssues({ width: 3000, height: 1000 }, settings({ size: custom(2000, 2000), fit: 'crop', method: 'ai' }))).toEqual([]);
  });
});

describe('estimaciones', () => {
  const source = { width: 1024, height: 1024 };
  const four = settings({ size: { kind: 'multiplier', factor: 4 } });
  const plan = planFor(source, four)!;

  it('la memoria crece con el resultado y la IA suma su modelo', () => {
    const lanczos = estimateMemory(source, plan, four);
    expect(lanczos).toBeGreaterThan(200 * MB);
    expect(lanczos).toBeLessThan(320 * MB);
    expect(estimateMemory(source, plan, { ...four, method: 'ai' })).toBeGreaterThan(lanczos + 256 * MB);
    expect(estimateMemory(source, planFor(source, settings({}))!, settings({}))).toBeLessThan(lanczos / 3);
  });

  it('avisa antes de lo que puede agotar la memoria, antes aún con poca memoria', () => {
    expect(memoryRisk(300 * MB)).toBe(false);
    expect(memoryRisk(400 * MB)).toBe(true);
    expect(memoryRisk(200 * MB, 4)).toBe(true);
    expect(memoryRisk(200 * MB, 8)).toBe(false);
  });

  it('el tiempo: la IA tarda mucho más que Lanczos, y sin gráfica más aún', () => {
    const lanczos = estimateSeconds(source, plan, four, 'webgpu');
    const gpu = estimateSeconds(source, plan, { ...four, method: 'ai' }, 'webgpu');
    const cpu = estimateSeconds(source, plan, { ...four, method: 'ai' }, 'wasm');
    expect(lanczos).toBeGreaterThan(0);
    expect(lanczos).toBeLessThan(5);
    expect(gpu).toBeGreaterThan(60 * lanczos);
    expect(cpu).toBeGreaterThan(3 * gpu);
  });
});
