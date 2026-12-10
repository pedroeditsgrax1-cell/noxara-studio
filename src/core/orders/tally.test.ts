import { describe, expect, it } from 'vitest';
import { countNew, formIdFrom, kindOf, onlineNotes, parseTally } from './tally';

// Forma de una página de pedidos de ejemplo (datos inventados).
const PAGE = {
  questions: [
    { id: 'Od4aAY', type: 'MULTIPLE_CHOICE', label: '¿Qué quieres hacer?' },
    { id: 'VvQGZM', type: 'INPUT_TEXT', label: 'Tu nombre' },
    { id: 'EvdKPB', type: 'INPUT_EMAIL', label: 'Tu correo' },
    { id: 'QvX1vG', type: 'INPUT_PHONE_NUMBER', label: 'Tu WhatsApp (opcional)' },
    { id: 'rGa5l2', type: 'TEXTAREA', label: '¿Qué quieres preguntar?' },
    { id: '4AJQ2A', type: 'FILE_UPLOAD', label: 'Sube la imagen de tu pin' },
    { id: 'j56ZBJ', type: 'INPUT_NUMBER', label: '¿Cuántos pines quieres?' },
    { id: '21aX4D', type: 'TEXTAREA', label: 'Cuéntame tu pedido' },
    { id: 'x4Mrdv', type: 'INPUT_DATE', label: '¿Qué día te lo entrego?' },
    { id: 'Pv1pAB', type: 'INPUT_TEXT', label: 'Tu grupo' },
    { id: 'dK9R7D', type: 'MULTIPLE_CHOICE', label: 'Tu turno' },
  ],
  submissions: [
    {
      id: 'a',
      isCompleted: true,
      submittedAt: '2026-12-02T02:10:26.000Z',
      responses: [
        { questionId: 'Od4aAY', answer: ['Hacer un pedido de pines personalizados'] },
        { questionId: 'VvQGZM', answer: 'Ana López' },
        { questionId: 'Pv1pAB', answer: '1-G' },
        { questionId: 'dK9R7D', answer: ['☀️ Turno matutino'] },
        { questionId: 'EvdKPB', answer: 'ana@example.com' },
        { questionId: '4AJQ2A', answer: [{ id: 'x', name: 'gato.jpg', url: 'https://storage.tally.so/private/gato.jpg?id=x', mimeType: 'image/jpeg' }] },
        { questionId: 'j56ZBJ', answer: 3 },
        { questionId: '21aX4D', answer: 'Para regalar ' },
        { questionId: 'x4Mrdv', answer: '2026-12-03' },
      ],
    },
    {
      id: 'b',
      isCompleted: true,
      submittedAt: '2026-12-05T06:12:10.000Z',
      responses: [
        { questionId: 'Od4aAY', answer: ['Tengo una pregunta'] },
        { questionId: 'VvQGZM', answer: 'Luis' },
        { questionId: 'QvX1vG', answer: '+52 656 000 0000' },
        { questionId: 'rGa5l2', answer: '¿Hacen de 58 mm?' },
      ],
    },
    { id: 'c', isCompleted: false, submittedAt: '2026-12-06T00:00:00.000Z', responses: [] },
  ],
};

describe('pedidos de la página de Tally', () => {
  it('lee nombre, grupo, turno, correo, imágenes, cuántos, qué pidió y la fecha', () => {
    const [question, order] = parseTally(PAGE);
    expect(order).toMatchObject({
      id: 'a',
      kind: 'pedido',
      name: 'Ana López',
      group: '1-G',
      shift: 'Turno matutino',
      email: 'ana@example.com',
      quantity: 3,
      details: ['Para regalar'],
      date: '2026-12-03',
    });
    expect(order?.images).toEqual([{ name: 'gato.jpg', url: 'https://storage.tally.so/private/gato.jpg?id=x' }]);
    expect(question).toMatchObject({ id: 'b', kind: 'pregunta', whatsapp: '+52 656 000 0000', details: ['¿Hacen de 58 mm?'] });
  });

  it('deja fuera las respuestas a medias y ordena de la más nueva a la más vieja', () => {
    expect(parseTally(PAGE).map((order) => order.id)).toEqual(['b', 'a']);
  });

  it('reconoce el tipo de mensaje por la opción elegida', () => {
    expect(kindOf('Hacer un pedido de pines personalizados')).toBe('pedido');
    expect(kindOf('Quiero preguntar algo sobre los pines')).toBe('pregunta');
    expect(kindOf('Cambiar el día de entrega')).toBe('cambio');
    expect(kindOf('Pedido especial (algo que no está en la página)')).toBe('especial');
  });

  it('cuenta los nuevos y arma las notas del pedido', () => {
    const orders = parseTally(PAGE);
    expect(countNew(orders, Date.parse('2026-12-03T00:00:00Z'))).toBe(1);
    expect(onlineNotes(orders[1]!)).toBe('Para regalar · Grupo 1-G, Turno matutino · Entrega: 2026-12-03 · Pidió 3');
  });
});

describe('código de la página', () => {
  it('acepta el código solo o el link completo', () => {
    expect(formIdFrom(' abc123 ')).toBe('abc123');
    expect(formIdFrom('https://tally.so/r/abc123')).toBe('abc123');
    expect(formIdFrom('tally.so/forms/abc123/edit')).toBe('abc123');
    expect(formIdFrom('https://tally.so/embed/abc123?alignLeft=1')).toBe('abc123');
  });

  it('no inventa uno si no lo reconoce', () => {
    expect(formIdFrom('')).toBe('');
    expect(formIdFrom('https://example.com/r/abc123')).toBe('');
    expect(formIdFrom('no es un código')).toBe('');
  });
});
