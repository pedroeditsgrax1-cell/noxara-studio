import { describe, expect, it } from 'vitest';
import { chooseVersion, encodeQr, QrTooLongError } from './encode';
import { qrParts, qrText, QR_DEFAULT_LOOK } from './vector';

// Matriz verificada con un lector de códigos QR (OpenCV) al escribir el codificador.
const HOLA_L = ["111111101111101111111", "100000101101101000001", "101110100111001011101", "101110100101101011101", "101110101000101011101", "100000101010001000001", "111111101010101111111", "000000001111000000000", "111001101111111110011", "101110010010000001100", "000010100100001000001", "100110000110100011000", "111001100100001001110", "000000001111011101100", "111111100011110111101", "100000101001011101000", "101110100101111111101", "101110100100000000000", "101110101110001000111", "100000101000100010000", "111111101000001001101"];

describe('codificador QR', () => {
  it('da exactamente el código conocido de «HOLA» (versión 1, nivel L)', () => {
    const qr = encodeQr('HOLA', 'L');
    expect(qr.version).toBe(1);
    expect(qr.modules.map((row) => row.map((cell) => (cell ? 1 : 0)).join(''))).toEqual(HOLA_L);
  });

  it('elige la versión más chica que alcanza y crece con el texto', () => {
    expect(chooseVersion(17, 'L')).toBe(1);
    expect(chooseVersion(18, 'L')).toBe(2);
    expect(encodeQr('x'.repeat(300), 'M').size).toBe(13 * 4 + 17);
    expect(() => chooseVersion(3000, 'H')).toThrow(QrTooLongError);
  });

  it('pone los tres cuadros de las esquinas', () => {
    const { modules, size } = encodeQr('https://noxara.app', 'H');
    for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]] as const) {
      expect(modules[y]![x]).toBe(true);
      expect(modules[y + 1]![x + 1]).toBe(false);
      expect(modules[y + 3]![x + 3]).toBe(true);
    }
  });
});

describe('dibujo del QR y contenidos', () => {
  it('el dibujo mide el código más el margen y trae fondo, datos y esquinas', () => {
    const qr = encodeQr('HOLA', 'L');
    const view = qrParts(qr, QR_DEFAULT_LOOK);
    expect(view.viewWidth).toBe(21 + 8);
    expect(view.parts).toHaveLength(1 + 1 + 6);
    expect(qrParts(qr, { ...QR_DEFAULT_LOOK, background: null }).parts).toHaveLength(7);
    for (const part of view.parts) expect(part.d).toMatch(/^[MmLlHhVvAaZz0-9.\s-]+$/);
  });

  it('arma los textos de enlace, WhatsApp, WiFi, correo y teléfono', () => {
    expect(qrText({ kind: 'link', url: 'instagram.com/tumarca' })).toBe('https://instagram.com/tumarca');
    expect(qrText({ kind: 'link', url: 'https://x.com' })).toBe('https://x.com');
    expect(qrText({ kind: 'whatsapp', phone: '+52 656 123 4567', message: 'Hola, quiero un pin' })).toBe('https://wa.me/526561234567?text=Hola%2C%20quiero%20un%20pin');
    expect(qrText({ kind: 'wifi', ssid: 'Mi;Casa', password: 'a:b', hidden: false })).toBe('WIFI:T:WPA;S:Mi\\;Casa;P:a\\:b;;');
    expect(qrText({ kind: 'wifi', ssid: 'Libre', password: '', hidden: true })).toBe('WIFI:T:nopass;S:Libre;H:true;;');
    expect(qrText({ kind: 'email', to: 'yo@tienda.mx', subject: 'Pedido' })).toBe('mailto:yo@tienda.mx?subject=Pedido');
    expect(qrText({ kind: 'phone', phone: '656 123 4567' })).toBe('tel:6561234567');
    expect(qrText({ kind: 'link', url: '  ' })).toBe('');
  });
});
