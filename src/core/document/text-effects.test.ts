import { describe, expect, it } from 'vitest';
import { TEXT_EFFECT_IDS, textEffectPatch } from './text-effects';

const text = { color: '#7C3AED', fontSize: 80 };

describe('efectos de texto', () => {
  it('«sin efecto» deja el texto limpio y recupera un color vuelto invisible', () => {
    const hollow = textEffectPatch('hollow', text);
    expect(hollow.color).toBe('#7C3AED00');
    expect(textEffectPatch('none', { ...text, color: hollow.color })).toEqual({
      shadow: null,
      stroke: null,
      strokeWidth: 0,
      gradient: null,
      curve: 0,
      color: '#7C3AED',
    });
  });

  it('el efecto crece con el tamaño de letra', () => {
    const small = textEffectPatch('lifted', { ...text, fontSize: 40 });
    const big = textEffectPatch('lifted', { ...text, fontSize: 200 });
    expect(big.shadow?.offsetX).toBe((small.shadow?.offsetX ?? 0) * 5);
  });

  it('el contorno contrasta con el relleno', () => {
    expect(textEffectPatch('outline', { ...text, color: '#FFFFFF' }).stroke).toBe('#111111');
    expect(textEffectPatch('outline', { ...text, color: '#000000' }).stroke).toBe('#FFFFFF');
  });

  it('cada efecto cambia algo respecto a no tener efecto', () => {
    const none = JSON.stringify(textEffectPatch('none', text));
    for (const id of TEXT_EFFECT_IDS.filter((effect) => effect !== 'none')) {
      expect(JSON.stringify(textEffectPatch(id, text))).not.toBe(none);
    }
  });
});
