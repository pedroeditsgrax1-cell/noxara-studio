import { describe, expect, it } from 'vitest';
import { sanitizeSvg } from './sanitize';

const wrap = (body: string, attrs = 'viewBox="0 0 100 100"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;

function code(run: () => unknown): string | null {
  try {
    run();
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'otro';
  }
}

describe('SVG importado', () => {
  it('convierte las formas básicas en trazados', () => {
    const result = sanitizeSvg(
      wrap(
        '<rect width="10" height="10"/><circle cx="5" cy="5" r="5"/><ellipse cx="5" cy="5" rx="4" ry="2"/>' +
          '<line x1="0" y1="0" x2="5" y2="5" stroke="#000"/><polyline points="0,0 5,5 9,1" fill="none" stroke="#000"/>' +
          '<polygon points="0,0 5,5 9,1"/><path d="M0 0L5 5Z"/>',
      ),
    );
    expect(result.parts).toHaveLength(7);
    expect(result.dropped).toBe(0);
    expect(result.viewWidth).toBe(100);
  });

  it('sin viewBox usa el ancho y el alto', () => {
    const result = sanitizeSvg(wrap('<path d="M0 0L1 1"/>', 'width="300" height="150"'));
    expect([result.viewWidth, result.viewHeight]).toEqual([300, 150]);
  });

  it('un origen distinto de cero se traslada', () => {
    const result = sanitizeSvg(wrap('<path d="M0 0L1 1"/>', 'viewBox="10 20 100 100"'));
    expect(result.parts[0]?.transform).toEqual([1, 0, 0, 1, -10, -20]);
  });

  it('hereda el estilo y compone las transformaciones de los grupos', () => {
    const result = sanitizeSvg(wrap('<g fill="#FF0000" transform="translate(10 20)"><g transform="scale(2)"><path d="M0 0L1 1"/></g></g>'));
    expect(result.parts[0]).toMatchObject({ fill: '#FF0000', transform: [2, 0, 0, 2, 10, 20] });
  });

  it('entiende colores con nombre, rgb y atributos en style', () => {
    const result = sanitizeSvg(wrap('<path d="M0 0" fill="red"/><path d="M0 0" fill="rgb(0, 128, 255)"/><path d="M0 0" style="fill:#123;stroke:blue;stroke-width:3"/>'));
    expect(result.parts.map((part) => part.fill)).toEqual(['#FF0000', '#0080FF', '#123']);
    expect(result.parts[2]).toMatchObject({ stroke: '#0000FF', strokeWidth: 3 });
  });

  it('lo que no pinta nada no entra', () => {
    expect(sanitizeSvg(wrap('<path d="M0 0" fill="none"/><path d="M1 1"/>')).parts).toHaveLength(1);
  });

  it('elimina scripts, eventos, foreignObject y enlaces', () => {
    const hostile = wrap(
      `<script>alert(1)</script>
       <svg:script>alert(2)</svg:script>
       <foreignObject><body xmlns="http://www.w3.org/1999/xhtml" onload="alert(3)"/></foreignObject>
       <image href="https://x.example/a.png"/>
       <use href="https://x.example/b.svg#c"/>
       <style>@import url(https://x.example/c.css)</style>
       <a href="javascript:alert(4)"><path d="M0 0L1 1" onclick="alert(5)" fill="#111111"/></a>
       <rect width="9" height="9" onmouseover="alert(6)"/>`,
      'viewBox="0 0 100 100" onload="alert(7)"',
    );
    const result = sanitizeSvg(hostile);
    const json = JSON.stringify(result);
    expect(json).not.toMatch(/alert|script|href|onclick|onload|onmouseover|example|foreign|javascript/i);
    expect(result.parts).toHaveLength(1);
    expect(result.dropped).toBeGreaterThan(0);
  });

  it('un trazado con algo que no sean números y órdenes se descarta', () => {
    const result = sanitizeSvg(wrap(`<path d="M0 0L1 1"/><path d="M0 0&quot;/&gt;&lt;script&gt;"/>`));
    expect(result.parts).toHaveLength(1);
    expect(result.dropped).toBe(1);
  });

  it('una referencia externa en un color queda sin pintura', () => {
    const result = sanitizeSvg(wrap('<path d="M0 0" fill="url(https://x.example/a.svg#p)" stroke="#000"/>'));
    expect(result.parts[0]).toMatchObject({ fill: null, stroke: '#000' });
  });

  it('ignora el DOCTYPE: las entidades nunca se expanden', () => {
    const bomb = `<!DOCTYPE svg [<!ENTITY a "x"><!ENTITY b "&a;&a;">]>${wrap('<path d="M0 0" fill="#000"/>')}`;
    expect(sanitizeSvg(bomb).parts).toHaveLength(1);
  });

  it('dentro de defs nada se dibuja', () => {
    expect(sanitizeSvg(wrap('<defs><path d="M9 9"/></defs><path d="M0 0L1 1"/>')).parts).toHaveLength(1);
  });

  it('avisa si no queda nada que editar', () => {
    expect(code(() => sanitizeSvg(wrap('<text>Hola</text>')))).toBe('svg-unusable');
    expect(code(() => sanitizeSvg('no es un svg'))).toBe('svg-unusable');
    expect(code(() => sanitizeSvg('<html><path d="M0 0"/></html>'))).toBe('svg-unusable');
  });

  it('limita el anidamiento', () => {
    expect(code(() => sanitizeSvg(wrap(`${'<g>'.repeat(100)}<path d="M0 0"/>${'</g>'.repeat(100)}`)))).toBe('svg-unusable');
  });
});
