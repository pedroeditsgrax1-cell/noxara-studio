// Voz grabada (versión 1.2.2): mono, sin silencios en los extremos y con buen volumen.
import { describe, expect, it } from 'vitest';
import { PAD_SECONDS, TARGET_PEAK, normalize, prepareVoice, toMono, trimSilence } from './voice';

describe('voz grabada', () => {
  it('mezcla los canales en uno', () => {
    expect([...toMono([new Float32Array([0.5, 0]), new Float32Array([0.5, 1])])]).toEqual([0.5, 0.5]);
  });

  it('quita los silencios de los extremos y deja un margen', () => {
    const rate = 100;
    const samples = new Float32Array(300);
    samples.fill(0.5, 100, 150);
    const trimmed = trimSilence(samples, rate);
    expect(trimmed.length).toBe(50 + 2 * PAD_SECONDS * rate);
    expect(trimSilence(new Float32Array(10), rate).length).toBe(0);
  });

  it('sube el volumen hasta el pico deseado sin pasarse', () => {
    const louder = normalize(new Float32Array([0.2, -0.4]));
    expect(Math.abs(louder[1] as number)).toBeCloseTo(TARGET_PEAK, 5);
    const quiet = normalize(new Float32Array([0.001]));
    expect(quiet[0]).toBeCloseTo(0.008, 5);
    expect(prepareVoice([new Float32Array(5)], 100).length).toBe(0);
  });
});
