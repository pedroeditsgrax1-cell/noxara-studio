import { describe, expect, it } from 'vitest';
import { isNewer, parseInline, parseNotes } from './release-notes';

describe('notas de versión', () => {
  it('convierte títulos, viñetas y párrafos; salta el título principal', () => {
    const blocks = parseNotes('# NOXARA STUDIO 1.2.5\n\n## Código abierto\n- Licencia **GPL-3.0**.\nTexto suelto.');
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'item', 'paragraph']);
    expect(blocks[1]?.text).toEqual([
      { kind: 'text', text: 'Licencia ' },
      { kind: 'bold', text: 'GPL-3.0' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('solo acepta enlaces https y deja el HTML como texto', () => {
    expect(parseInline('[ver](https://github.com/x) y [malo](javascript:alert(1)) <b>x</b>')).toEqual([
      { kind: 'link', text: 'ver', href: 'https://github.com/x' },
      { kind: 'text', text: ' y [malo](javascript:alert(1)) <b>x</b>' },
    ]);
  });

  it('compara versiones por números', () => {
    expect(isNewer('1.2.10', '1.2.9')).toBe(true);
    expect(isNewer('v1.2.5', '1.2.5')).toBe(false);
    expect(isNewer('1.3.0', '1.2.99')).toBe(true);
  });
});
