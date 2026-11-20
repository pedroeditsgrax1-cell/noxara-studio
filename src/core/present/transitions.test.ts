import { describe, expect, it } from 'vitest';
import { REDUCED_MOTION_MAX_MS, effectiveTransition, transitionPlan } from './transitions';

describe('transiciones de la presentación', () => {
  it('sin transición el cambio es instantáneo', () => {
    expect(transitionPlan({ type: 'none', duration: 600 }, 1, false)).toBeNull();
  });

  it('deslizar y empujar entran por el lado que toca según la dirección', () => {
    const forward = transitionPlan({ type: 'slide', duration: 700 }, 1, false);
    expect(forward).toMatchObject({ type: 'slide', duration: 700, outgoing: null });
    expect(forward?.incoming[0]).toEqual({ transform: 'translateX(100%)' });
    const back = transitionPlan({ type: 'push', duration: 500 }, -1, false);
    expect(back?.incoming[0]).toEqual({ transform: 'translateX(-100%)' });
    expect(back?.outgoing?.[1]).toEqual({ transform: 'translateX(100%)' });
  });

  it('fundido, acercar y barrido tienen sus fotogramas', () => {
    expect(transitionPlan({ type: 'fade', duration: 300 }, 1, false)?.incoming).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    const zoom = transitionPlan({ type: 'zoom', duration: 300 }, 1, false);
    expect(zoom?.incoming[0]).toMatchObject({ opacity: 0 });
    expect(zoom?.outgoing?.[1]).toMatchObject({ opacity: 0 });
    expect(transitionPlan({ type: 'wipe', duration: 300 }, 1, false)?.incoming[0]).toEqual({ clipPath: 'inset(0 100% 0 0)' });
    expect(transitionPlan({ type: 'wipe', duration: 300 }, -1, false)?.incoming[0]).toEqual({ clipPath: 'inset(0 0 0 100%)' });
  });

  it('con movimiento reducido nada se desplaza: como mucho un fundido corto', () => {
    for (const type of ['slide', 'push', 'zoom', 'wipe'] as const) expect(effectiveTransition(type, true)).toBe('fade');
    expect(effectiveTransition('none', true)).toBe('none');
    const plan = transitionPlan({ type: 'push', duration: 3000 }, 1, true);
    expect(plan).toMatchObject({ type: 'fade', duration: REDUCED_MOTION_MAX_MS, outgoing: null });
    expect(JSON.stringify(plan)).not.toContain('translate');
  });
});
