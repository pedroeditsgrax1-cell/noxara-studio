import { describe, expect, it } from 'vitest';
import { emptyOrder, itemsByProduct, orderDue, orderMessage, orderPieces, orderTotal, type Order } from './model';
import { cleanPacks, DEFAULT_COSTS, packTotal, priceFor, roundPrice, unitPriceFor, type PricePack } from './pricing';
import { PRODUCTS, productById } from './products';
import { perSheet, planMixedSheets } from './sheets';

describe('hojas de pedido', () => {
  it('caben 12 pines de 44 mm, 9 photocards y 9 sobres por hoja carta (dejando 16 mm abajo)', () => {
    expect(perSheet(productById('pin44'))).toBe(12);
    expect(perSheet(productById('photocard'))).toBe(9);
    expect(perSheet(productById('sobre'))).toBe(9);
    for (const product of PRODUCTS) expect(perSheet(product)).toBeGreaterThan(0);
  });

  it('mezcla diseños de varios proyectos y cuenta los huecos', () => {
    const pin = productById('pin44');
    const plan = planMixedSheets(pin, [
      { projectId: 'stitch', page: 0, copies: 3 },
      { projectId: 'bts', page: 1, copies: 5 },
      { projectId: 'logo', page: 0, copies: 6 },
    ]);
    expect(plan.pieces).toBe(14);
    expect(plan.sheets).toHaveLength(2);
    expect(plan.sheets[0]?.length).toBe(12);
    expect(plan.sheets[1]?.length).toBe(2);
    expect(plan.empty).toBe(10);
    expect(plan.sheets[0]?.[3]?.design).toEqual({ projectId: 'bts', page: 1 });
  });

  it('rellena los huecos de la última hoja con los diseños de stock, uno tras otro', () => {
    const plan = planMixedSheets(productById('pin44'), [{ projectId: 'a', page: 0, copies: 10 }], [
      { projectId: 's1', page: 0 },
      { projectId: 's2', page: 0 },
    ]);
    expect(plan.sheets).toHaveLength(1);
    expect(plan.sheets[0]?.length).toBe(12);
    expect(plan.sheets[0]?.slice(10).map((piece) => [piece.design.projectId, piece.filler])).toEqual([
      ['s1', true],
      ['s2', true],
    ]);
  });

  it('una hoja llena no se rellena', () => {
    const plan = planMixedSheets(productById('pin44'), [{ projectId: 'a', page: 0, copies: 12 }], [{ projectId: 's', page: 0 }]);
    expect(plan.empty).toBe(0);
    expect(plan.sheets.flat().some((piece) => piece.filler)).toBe(false);
  });
});

describe('precios', () => {
  it('reparte papel y tinta entre las piezas de la hoja y suma el botón', () => {
    const result = priceFor(DEFAULT_COSTS, 12, 3, 25);
    expect(result.printCost).toBeCloseTo(0.67, 2);
    expect(result.unitCost).toBeCloseTo(3.67, 2);
    expect(result.suggested).toBe(10);
    expect(result.profit).toBeCloseTo(21.33, 2);
    expect(result.wholesale).toBe(22);
  });

  it('redondea a precios bonitos y aplica mayoreo desde la cantidad', () => {
    expect(roundPrice(21.2)).toBe(25);
    expect(roundPrice(25)).toBe(25);
    expect(unitPriceFor(DEFAULT_COSTS, 25, 9)).toBe(25);
    expect(unitPriceFor(DEFAULT_COSTS, 25, 10)).toBe(22);
  });
});

describe('precios por paquete', () => {
  // Los de la página de Pin Imperial: 1 por $20, 5 por $90, 10 por $160, 20 por $310 y 30 por $460.
  const packs: PricePack[] = [
    { pieces: 30, price: 460 },
    { pieces: 5, price: 90 },
    { pieces: 10, price: 160 },
    { pieces: 20, price: 310 },
  ];

  it('limpia, ordena y deja uno por cantidad', () => {
    expect(cleanPacks([{ pieces: 10, price: 160 }, { pieces: 1, price: 20 }, { pieces: 5, price: 0 }, { pieces: 5, price: 90 }, { pieces: 10, price: 150 }])).toEqual([
      { pieces: 5, price: 90 },
      { pieces: 10, price: 150 },
    ]);
    expect(cleanPacks(undefined)).toEqual([]);
  });

  it('cobra el paquete exacto', () => {
    expect(packTotal(20, packs, 1)).toBe(20);
    expect(packTotal(20, packs, 5)).toBe(90);
    expect(packTotal(20, packs, 10)).toBe(160);
    expect(packTotal(20, packs, 20)).toBe(310);
    expect(packTotal(20, packs, 30)).toBe(460);
  });

  it('usa el paquete más grande que quepa una vez y lo que sobra a precio de una pieza', () => {
    expect(packTotal(20, packs, 7)).toBe(130);
    expect(packTotal(20, packs, 15)).toBe(260);
    expect(packTotal(20, packs, 25)).toBe(410);
    expect(packTotal(20, packs, 60)).toBe(1060);
    expect(packTotal(20, packs, 0)).toBe(0);
  });

  it('el precio c/u suma el total exacto y reemplaza al mayoreo', () => {
    const unit = unitPriceFor(DEFAULT_COSTS, 20, 7, packs);
    expect(Math.round(unit * 7 * 100) / 100).toBe(130);
    expect(unitPriceFor(DEFAULT_COSTS, 20, 10, packs)).toBe(16);
    expect(unitPriceFor(DEFAULT_COSTS, 20, 3, packs)).toBe(20);
    expect(unitPriceFor(DEFAULT_COSTS, 20, 10)).toBe(17);
  });
});

describe('pedidos', () => {
  const order: Order = {
    ...emptyOrder('o1', 0),
    client: 'Ana',
    paid: 50,
    items: [
      { id: 'i1', product: 'pin44', projectId: 'p', page: 0, label: 'Stitch', copies: 3, unitPrice: 25 },
      { id: 'i2', product: 'photocard', projectId: 'q', page: 0, label: 'BTS', copies: 4, unitPrice: 15 },
    ],
  };

  it('suma total, piezas y lo que falta por cobrar', () => {
    expect(orderTotal(order)).toBe(135);
    expect(orderPieces(order)).toBe(7);
    expect(orderDue(order)).toBe(85);
    expect(orderDue({ ...order, paid: 500 })).toBe(0);
  });

  it('agrupa por producto y arma el mensaje de WhatsApp', () => {
    expect([...itemsByProduct(order.items).keys()]).toEqual(['pin44', 'photocard']);
    const text = orderMessage(order, (id) => productById(id).name, (value) => `$${value}`);
    expect(text).toContain('Hola Ana');
    expect(text).toContain('3 × Pin de 44 mm — Stitch ($25 c/u)');
    expect(text).toContain('Total: $135');
    expect(text).toContain('Falta: $85');
  });
});

describe('catálogo', () => {
  it('pocos diseños en 2 columnas, muchos en más; la última fila incompleta va centrada', async () => {
    const { catalogColumns, catalogLayout } = await import('./catalog');
    expect(catalogColumns(3)).toBe(2);
    expect(catalogColumns(12)).toBe(4);
    const layout = catalogLayout(5);
    expect(layout.columns).toBe(3);
    expect(layout.cells).toHaveLength(5);
    const lastRow = layout.cells.slice(3);
    const middle = (lastRow[0]!.x + lastRow[1]!.x + layout.tile) / 2;
    expect(Math.abs(middle - layout.width / 2)).toBeLessThan(1);
    expect(layout.height).toBeGreaterThan(layout.header + 2 * layout.tile);
  });
});

describe('aviso de copia de seguridad', () => {
  it('avisa si nunca se hizo o si pasó una semana, y no con pocos proyectos', async () => {
    const { backupDue } = await import('../../features/settings/BackupReminder');
    const day = 24 * 60 * 60 * 1000;
    expect(backupDue(null, 5, 10 * day)).toBeNull();
    expect(backupDue(2 * day, 5, 10 * day)).toBe(8);
    expect(backupDue(5 * day, 5, 10 * day)).toBe(false);
    expect(backupDue(null, 2, 10 * day)).toBe(false);
  });
});

describe('copias en Google Drive', () => {
  it('deja solo las 4 más nuevas', async () => {
    const { backupsToDelete } = await import('../drive-backup');
    const files = ['2026-12-01', '2026-12-08', '2026-11-24', '2026-12-15', '2026-11-17', '2026-11-10'].map((day, index) => ({ id: String(index), name: day, createdTime: `${day}T10:00:00Z` }));
    expect(backupsToDelete(files).map((file) => file.name)).toEqual(['2026-11-17', '2026-11-10']);
    expect(backupsToDelete(files.slice(0, 3))).toEqual([]);
  });
});
