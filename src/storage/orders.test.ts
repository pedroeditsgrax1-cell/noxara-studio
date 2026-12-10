import { describe, expect, it } from 'vitest';
import { defaultBusiness, parseBusiness } from './orders';

describe('ajustes del negocio', () => {
  it('lee los paquetes guardados y descarta los que vienen mal', () => {
    const base = defaultBusiness();
    const parsed = parseBusiness({
      ...base,
      products: {
        ...base.products,
        pin58: { price: 20, extraCost: 4, packs: [{ pieces: 10, price: 160 }, { pieces: 5, price: 90 }, { pieces: 'x', price: 1 }, null, { pieces: 1, price: 20 }] },
      },
    });
    expect(parsed.products.pin58).toEqual({ price: 20, extraCost: 4, packs: [{ pieces: 5, price: 90 }, { pieces: 10, price: 160 }] });
  });

  it('los ajustes de antes, sin paquetes, siguen igual', () => {
    const base = defaultBusiness();
    const parsed = parseBusiness({ ...base, products: { ...base.products, pin44: { price: 30, extraCost: 3 } } });
    expect(parsed.products.pin44).toEqual({ price: 30, extraCost: 3 });
    expect(parsed.products.pin58.packs).toBeUndefined();
  });
});
