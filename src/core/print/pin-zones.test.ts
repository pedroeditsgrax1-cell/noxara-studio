import { describe, expect, it } from 'vitest';
import { frame } from '../../features/templates/builders';
import { DPI_PRINT, toPixels } from '../document/units';
import { pinSizeFor, pinZones } from './pin-zones';

const mm = (value: number) => toPixels(value, 'mm', DPI_PRINT);

describe('zonas del pin', () => {
  it('reconoce el papel de 54 y 55 mm (botón de 44 mm) y el de 70 mm', () => {
    expect(pinSizeFor(54)).toMatchObject({ face: 44, safe: 40 });
    expect(pinSizeFor(55)).toMatchObject({ face: 44, safe: 40 });
    expect(pinSizeFor(70)).toMatchObject({ face: 58 });
    expect(pinSizeFor(50)).toBeNull();
  });

  it('marca el frente de 44 mm y la zona segura de 40 mm al centro del círculo', () => {
    const pin = frame([mm(10), mm(20), mm(54), mm(54)], 'circle', 'transparent', { name: 'Foto 1' });
    const [zone] = pinZones([pin], DPI_PRINT);
    expect(zone).toBeDefined();
    expect(zone!.cx).toBeCloseTo(pin.x + pin.width / 2);
    expect(zone!.cy).toBeCloseTo(pin.y + pin.height / 2);
    expect((zone!.faceRadius * 2 * 25.4) / DPI_PRINT).toBeCloseTo(44);
    expect((zone!.safeRadius * 2 * 25.4) / DPI_PRINT).toBeCloseTo(40);
  });

  it('ignora cuadros, stickers de 5 cm y marcos ocultos', () => {
    const square = frame([0, 0, mm(54), mm(54)], 'square', 'transparent');
    const sticker = frame([0, 0, mm(50), mm(50)], 'circle', 'transparent');
    const hidden = { ...frame([0, 0, mm(54), mm(54)], 'circle', 'transparent'), visible: false };
    expect(pinZones([square, sticker, hidden], DPI_PRINT)).toEqual([]);
  });
});
