import { describe, expect, it } from 'vitest';
import type { DocumentObject } from './model';
import { frameShapeFor, pickPhotoTarget, shapeToFrame } from './photo-target';

const base = { id: 'a', name: 'Círculo', x: 10, y: 20, width: 100, height: 100, rotation: 15, opacity: 0.9, locked: false, visible: true, shadow: null };
const ellipse = { ...base, type: 'ellipse', fill: '#FF0000', stroke: '#000000', strokeWidth: 2, gradient: null } as DocumentObject;
const rect = { ...base, type: 'rect', fill: '#00FF00', stroke: null, strokeWidth: 0, gradient: null, cornerRadius: 0 } as DocumentObject;

describe('soltar una foto sobre una figura', () => {
  it('elige la forma de marco que corresponde', () => {
    expect(frameShapeFor(ellipse)).toBe('circle');
    expect(frameShapeFor(rect)).toBe('square');
    expect(frameShapeFor({ ...rect, cornerRadius: 20 } as DocumentObject)).toBe('rounded');
    expect(frameShapeFor({ ...base, type: 'polygon', sides: 3 } as unknown as DocumentObject)).toBeNull();
  });

  it('el marco queda en el mismo lugar, con el mismo borde, y la foto lo llena', () => {
    const frame = shapeToFrame(ellipse, 'asset:foto')!;
    expect(frame).toMatchObject({ id: 'a', type: 'frame', shape: 'circle', src: 'asset:foto', fit: 'cover', x: 10, y: 20, rotation: 15, fill: '#FF0000', stroke: '#000000', strokeWidth: 2 });
    expect(frame).not.toHaveProperty('gradient');
    expect(frame).not.toHaveProperty('cornerRadius');
  });
});

describe('dónde cae una foto (1.2.6)', () => {
  const frame = { ...base, id: 'marco', type: 'frame', shape: 'rounded', src: null, fit: 'cover', fill: '#D9DEE6', stroke: null, strokeWidth: 0, edit: null } as unknown as DocumentObject;
  const plate = { ...rect, id: 'placa' } as DocumentObject;
  const gem = { ...ellipse, id: 'rareza' } as DocumentObject;
  const all = () => true;

  it('con marcos en la página, la foto va al marco aunque haya figuras encima', () => {
    expect(pickPhotoTarget([frame, plate, gem], all)?.id).toBe('marco');
  });

  it('con marcos en la página, fuera de un marco no se mete en ninguna figura', () => {
    const outside = (object: DocumentObject) => object.id !== 'marco';
    expect(pickPhotoTarget([frame, plate, gem], outside)).toBeNull();
  });

  it('un marco bloqueado u oculto no cuenta', () => {
    expect(pickPhotoTarget([{ ...frame, locked: true } as DocumentObject, plate], all)).toBeNull();
    expect(pickPhotoTarget([{ ...frame, visible: false } as DocumentObject, plate], all)?.id).toBe('placa');
  });

  it('sin marcos, una figura sigue volviéndose marco (como en 1.2.2)', () => {
    expect(pickPhotoTarget([plate, gem], all)?.id).toBe('rareza');
    expect(pickPhotoTarget([plate, gem], all, { maxArea: 50 })).toBeNull();
    expect(pickPhotoTarget([plate, gem], all, { ignore: 'rareza' })?.id).toBe('placa');
  });
});
