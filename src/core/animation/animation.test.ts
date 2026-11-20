import { describe, expect, it } from 'vitest';
import type { DocumentObject, Keyframe, ObjectAnimation, Page, RectObject } from '../document/model';
import { cubicBezier, ease } from './easing';
import { addKeyframe, clampSpan, emptyAnimation, fitAnimationToPage, isEmptyAnimation, motionEffect, moveSpan, patchKeyframe, removeKeyframe } from './edit';
import {
  REST_POSE,
  animationEnd,
  emphasisPose,
  keyframePose,
  motionPose,
  objectPose,
  pageIsAnimated,
  pagePoses,
  reducedAnimation,
  type EvaluateContext,
} from './evaluate';

const context: EvaluateContext = { pageWidth: 1000, pageHeight: 500, pageDuration: 5000 };

function rect(id: string, animation: ObjectAnimation | null = null): RectObject {
  return {
    id,
    name: id,
    type: 'rect',
    x: 100,
    y: 100,
    width: 200,
    height: 100,
    rotation: 0,
    opacity: 1,
    locked: false,
    visible: true,
    shadow: null,
    fill: '#FF0000',
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    cornerRadius: 0,
    ...(animation ? { animation } : {}),
  };
}

const anim = (patch: Partial<ObjectAnimation>): ObjectAnimation => ({ ...emptyAnimation(), ...patch });
const key = (id: string, time: number, patch: Partial<Keyframe> = {}): Keyframe => ({ id, time, dx: 0, dy: 0, scale: 1, rotation: 0, opacity: 1, easing: 'linear', ...patch });
const close = (value: number, expected: number, digits = 6) => expect(value).toBeCloseTo(expected, digits);

describe('curvas', () => {
  it('los extremos son exactos y fuera de 0–1 se recortan', () => {
    for (const name of ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'back', 'bounce'] as const) {
      expect(ease(name, 0)).toBe(0);
      expect(ease(name, 1)).toBe(1);
      expect(ease(name, -3)).toBe(0);
      expect(ease(name, 7)).toBe(1);
    }
  });

  it('la Bézier coincide con las de CSS en puntos conocidos', () => {
    close(ease('ease-in-out', 0.5), 0.5, 4);
    // cubic-bezier(0.25, 0.1, 0.25, 1) («ease» de CSS) en x = 0.5 vale 0.8024…
    close(cubicBezier(0.25, 0.1, 0.25, 1)(0.5), 0.8024, 3);
    expect(ease('ease-in', 0.3)).toBeLessThan(0.3);
    expect(ease('ease-out', 0.3)).toBeGreaterThan(0.3);
  });

  it('las curvas suaves no retroceden; la de impulso se pasa y vuelve; el rebote toca el final varias veces', () => {
    let previous = 0;
    for (let i = 1; i <= 100; i += 1) {
      const value = ease('ease-in-out', i / 100);
      expect(value).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = value;
    }
    const samples = Array.from({ length: 99 }, (_, i) => ease('back', (i + 1) / 100));
    expect(Math.max(...samples)).toBeGreaterThan(1.05);
    close(ease('bounce', 1 / 2.75), 1, 6);
    close(ease('bounce', 2 / 2.75), 1, 6);
  });
});

describe('efectos de entrada y salida', () => {
  it('fundido, deslizar desde cada lado, escalar, saltar, girar y caer', () => {
    expect(motionPose(motionEffect('fade'), 0.25, context).opacity).toBe(0.25);
    const left = motionPose({ ...motionEffect('slide'), direction: 'left' }, 0, context);
    expect(left.dx).toBe(-300);
    expect(left.dy).toBe(0);
    expect(motionPose({ ...motionEffect('slide'), direction: 'right' }, 0.5, context).dx).toBe(150);
    expect(motionPose({ ...motionEffect('slide'), direction: 'up' }, 0, context).dy).toBe(-150);
    expect(motionPose({ ...motionEffect('slide'), direction: 'down' }, 0, context).dy).toBe(150);
    expect(motionPose(motionEffect('zoom'), 0, context).scale).toBeCloseTo(0.3);
    expect(motionPose(motionEffect('pop'), 0.5, context).scale).toBe(0.5);
    expect(motionPose({ ...motionEffect('spin'), direction: 'right' }, 0, context).rotation).toBe(180);
    expect(motionPose({ ...motionEffect('spin'), direction: 'left' }, 0, context).rotation).toBe(-180);
    expect(motionPose(motionEffect('drop'), 0, context).dy).toBe(-150);
    for (const type of ['fade', 'slide', 'zoom', 'pop', 'spin', 'drop', 'appear'] as const) {
      expect(motionPose(motionEffect(type), 1, context)).toEqual(REST_POSE);
    }
  });

  it('el énfasis vuelve a su sitio al acabar cada repetición', () => {
    for (const type of ['pulse', 'wiggle', 'flash', 'float'] as const) {
      const pose = emphasisPose({ type, duration: 1000 }, 0, { width: 100, height: 100 });
      close(pose.scale, 1);
      close(pose.rotation, 0);
      close(pose.opacity, 1);
      close(pose.dy, 0);
    }
    expect(emphasisPose({ type: 'pulse', duration: 1000 }, 0.5, { width: 1, height: 1 }).scale).toBeCloseTo(1.08);
    expect(emphasisPose({ type: 'turn', duration: 1000 }, 0.25, { width: 1, height: 1 }).rotation).toBe(90);
  });
});

describe('fotogramas clave', () => {
  const frames = [key('a', 1000, { dx: 0 }), key('b', 3000, { dx: 200, scale: 2, rotation: 90, opacity: 0.5 })];

  it('interpola entre dos y mantiene los extremos fuera de ellos', () => {
    expect(keyframePose([], 500)).toEqual(REST_POSE);
    expect(keyframePose(frames, 0).dx).toBe(0);
    expect(keyframePose(frames, 2000)).toEqual({ dx: 100, dy: 0, scale: 1.5, rotation: 45, opacity: 0.75 });
    expect(keyframePose(frames, 9000).dx).toBe(200);
  });

  it('cada tramo usa la curva del fotograma al que llega y el orden no importa', () => {
    const eased = [key('b', 3000, { dx: 200, easing: 'ease-in' }), key('a', 1000)];
    expect(keyframePose(eased, 2000).dx).toBeCloseTo(200 * ease('ease-in', 0.5));
  });

  it('añadir uno donde ya se mueve conserva la pose (no salta) y no duplica', () => {
    const start = anim({ keyframes: frames });
    const { animation, id } = addKeyframe(start, 2000, 'nuevo', 5000);
    expect(id).toBe('nuevo');
    expect(animation.keyframes.map((frame) => frame.id)).toEqual(['a', 'nuevo', 'b']);
    expect(keyframePose(animation.keyframes, 2000)).toEqual(keyframePose(frames, 2000));
    expect(addKeyframe(animation, 2000, 'otro', 5000).id).toBe('nuevo');
  });

  it('moverlo reordena, recorta el tiempo a la página y la escala a sus límites; borrarlo lo quita', () => {
    let animation = anim({ keyframes: frames });
    animation = patchKeyframe(animation, 'a', { time: 4000 }, 5000);
    expect(animation.keyframes.map((frame) => frame.id)).toEqual(['b', 'a']);
    animation = patchKeyframe(animation, 'a', { time: 99999, scale: 0, opacity: 3 }, 5000);
    expect(animation.keyframes[1]).toMatchObject({ time: 5000, scale: 0.01, opacity: 1 });
    expect(removeKeyframe(animation, 'a').keyframes).toHaveLength(1);
    expect(removeKeyframe(animation, 'nada')).toBe(animation);
  });
});

describe('evaluador en el tiempo t', () => {
  it('sin animación, quieto siempre; antes de aparecer y después de irse, invisible', () => {
    expect(objectPose(rect('r'), 1234, context)).toEqual(REST_POSE);
    const object = rect('r', anim({ start: 1000, end: 3000 }));
    expect(objectPose(object, 999, context).opacity).toBe(0);
    expect(objectPose(object, 1000, context)).toEqual(REST_POSE);
    expect(objectPose(object, 2999, context)).toEqual(REST_POSE);
    expect(objectPose(object, 3000, context).opacity).toBe(0);
  });

  it('entrada con retardo y duración; salida al final de la página si no tiene final', () => {
    const object = rect('r', anim({ start: 500, enter: { ...motionEffect('fade'), duration: 1000, easing: 'linear' }, exit: { ...motionEffect('fade'), duration: 1000, easing: 'linear' } }));
    expect(animationEnd(object.animation as ObjectAnimation, 5000)).toBe(5000);
    close(objectPose(object, 1000, context).opacity, 0.5);
    expect(objectPose(object, 2000, context).opacity).toBe(1);
    close(objectPose(object, 4500, context).opacity, 0.5);
    expect(objectPose(object, 5000, context).opacity).toBe(0);
  });

  it('deslizar entra desde fuera y llega exacto; el énfasis solo corre entre la entrada y la salida', () => {
    const object = rect(
      'r',
      anim({ enter: { type: 'slide', direction: 'left', duration: 1000, easing: 'linear' }, emphasis: { type: 'turn', duration: 1000 }, end: 4000, exit: { ...motionEffect('fade'), duration: 1000, easing: 'linear' } }),
    );
    expect(objectPose(object, 0, context).dx).toBe(-300);
    expect(objectPose(object, 500, context).dx).toBe(-150);
    expect(objectPose(object, 1000, context).dx).toBe(0);
    expect(objectPose(object, 1250, context).rotation).toBeCloseTo(90);
    expect(objectPose(object, 3500, context).rotation).toBe(0);
  });

  it('fotogramas clave y efectos se combinan (se suman desplazamientos y se multiplican tamaño y opacidad)', () => {
    const object = rect('r', anim({ enter: { ...motionEffect('zoom'), duration: 1000, easing: 'linear' }, keyframes: [key('k', 0, { dx: 50, scale: 2, opacity: 0.5 })] }));
    const pose = objectPose(object, 500, context);
    expect(pose.dx).toBe(50);
    close(pose.scale, 2 * 0.65);
    close(pose.opacity, 0.5 * 0.5);
  });

  it('con «reducir movimiento» todo es un fundido corto: nada se desplaza, crece ni gira', () => {
    const raw = anim({
      enter: { type: 'slide', direction: 'left', duration: 2000, easing: 'bounce' },
      emphasis: { type: 'wiggle', duration: 500 },
      keyframes: [key('k', 0, { dx: 300, rotation: 45, opacity: 0.5 })],
    });
    const reduced = reducedAnimation(raw);
    expect(reduced.enter).toMatchObject({ type: 'fade', duration: 400, easing: 'linear' });
    expect(reduced.emphasis).toBeNull();
    const pose = objectPose(rect('r', raw), 200, { ...context, reducedMotion: true });
    expect(pose).toMatchObject({ dx: 0, dy: 0, scale: 1, rotation: 0 });
    close(pose.opacity, 0.5 * 0.5);
  });

  it('las poses de la página son solo de los objetos de primer nivel animados', () => {
    const page: Page = {
      id: 'p',
      name: 'P',
      background: { type: 'solid', color: '#FFFFFF' },
      objects: [rect('quieto'), rect('animado', anim({ start: 1000 }))],
      guides: [],
      transition: { type: 'none', duration: 600 },
      notes: '',
      duration: 3000,
    };
    const poses = pagePoses(page, 500, { pageWidth: 100, pageHeight: 100 });
    expect([...poses.keys()]).toEqual(['animado']);
    expect(poses.get('animado')?.opacity).toBe(0);
    expect(pageIsAnimated(page)).toBe(true);
    expect(pageIsAnimated({ ...page, objects: [rect('quieto')] })).toBe(false);
  });
});

describe('tramo en la línea de tiempo', () => {
  it('recorta el tramo a la página con una duración mínima; llegar al final es «hasta el final»', () => {
    expect(clampSpan(-100, 2000, 5000)).toEqual({ start: 0, end: 2000 });
    expect(clampSpan(1000, 1020, 5000)).toEqual({ start: 1000, end: 1100 });
    expect(clampSpan(1000, 9000, 5000)).toEqual({ start: 1000, end: null });
    expect(clampSpan(9000, null, 5000)).toEqual({ start: 4900, end: null });
  });

  it('mover conserva la duración y no se sale', () => {
    const animation = anim({ start: 1000, end: 3000 });
    expect(moveSpan(animation, 500, 5000)).toMatchObject({ start: 1500, end: 3500 });
    expect(moveSpan(animation, 9000, 5000)).toMatchObject({ start: 3000, end: null });
    expect(moveSpan(animation, -9000, 5000)).toMatchObject({ start: 0, end: 2000 });
    expect(moveSpan(anim({ start: 2000, end: null }), -1000, 5000)).toMatchObject({ start: 1000, end: 4000 });
  });

  it('al acortar la página nada queda fuera; una animación vacía es como no tenerla', () => {
    const fitted = fitAnimationToPage(anim({ start: 4000, end: 4500, keyframes: [key('k', 4800)] }), 3000);
    expect(fitted).toMatchObject({ start: 2900, end: null });
    expect(fitted.keyframes[0]?.time).toBe(3000);
    const same = anim({ start: 100, end: 900 });
    expect(fitAnimationToPage(same, 5000)).toBe(same);
    expect(isEmptyAnimation(emptyAnimation())).toBe(true);
    expect(isEmptyAnimation(anim({ start: 1 }))).toBe(false);
  });
});

describe('objetos de prueba', () => {
  it('el rectángulo base es un objeto válido', () => {
    const object: DocumentObject = rect('x');
    expect(object.type).toBe('rect');
  });
});
