import { describe, expect, it } from 'vitest';
import { fitBox, MOCKUP_KINDS, MOCKUP_SURFACES } from './compose';

describe('mockups (versión 1.2.2)', () => {
  it('acomoda el diseño llenando o cabiendo entero', () => {
    expect(fitBox({ width: 200, height: 100 }, { width: 100, height: 100 }, 'cover')).toEqual({ width: 200, height: 100 });
    expect(fitBox({ width: 200, height: 100 }, { width: 100, height: 100 }, 'contain')).toEqual({ width: 100, height: 50 });
  });

  it('ofrece chapa, carta, sticker, teléfono y cartel, con varias superficies', () => {
    expect(MOCKUP_KINDS.map((entry) => entry.kind)).toEqual(['pin', 'card', 'sticker', 'phone', 'poster']);
    expect(MOCKUP_SURFACES.length).toBeGreaterThanOrEqual(4);
  });
});
