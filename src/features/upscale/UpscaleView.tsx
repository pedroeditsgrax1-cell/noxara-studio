// Vista de «Mejorar y ampliar»: el resultado con zoom real (al 100 % un píxel de la imagen es un
// píxel de la pantalla) y la comparación antes y después con una división que se arrastra o se
// mueve con las flechas. «Antes» es el original sin procesar, colocado igual que el resultado.
import { Columns2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { planFor, type UpscalePlan } from '../../core/upscale/plan';
import { t } from '../../i18n/es-MX';
import { useUpscale, type UpscaleSource, type UpscaleZoom } from '../../state/upscale/store';
import { cn } from '../../ui/cn';
import { useObjectUrl } from '../../ui/hooks';
import { UpscaleCropStage } from './UpscaleCrop';

const ZOOMS: readonly [UpscaleZoom, string][] = [
  ['fit', t.upscale.view.fit],
  [1, t.upscale.view.actual],
  [2, t.upscale.view.double],
];

/** `mount` cambia cuando el elemento se vuelve a montar (al salir del recorte). */
function useSize(ref: RefObject<HTMLElement | null>, mount: unknown): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, [ref, mount]);
  return size;
}

/**
 * Dónde va el original dentro del resultado (en píxeles del resultado), según el plan. Con
 * recorte, el original se desplaza para que solo se vea la zona recortada (el resto queda fuera
 * del recuadro, que lo oculta).
 */
function beforeBox(source: UpscaleSource, plan: UpscalePlan) {
  const dest = plan.place ?? { x: 0, y: 0, width: plan.width, height: plan.height };
  const sx = dest.width / plan.src.width;
  const sy = dest.height / plan.src.height;
  const offsetX = plan.src.x + (plan.crop?.x ?? 0);
  const offsetY = plan.src.y + (plan.crop?.y ?? 0);
  // Con «extender bordes» y recorte, lo que sobresale de la zona no debe enseñar el resto de la foto.
  const zone = plan.crop
    ? { x: dest.x + (0 - plan.src.x) * sx, y: dest.y + (0 - plan.src.y) * sy, width: plan.crop.width * sx, height: plan.crop.height * sy }
    : null;
  const clip = zone
    ? (() => {
        const x0 = Math.max(dest.x, zone.x);
        const y0 = Math.max(dest.y, zone.y);
        return { x: x0, y: y0, width: Math.max(0, Math.min(dest.x + dest.width, zone.x + zone.width) - x0), height: Math.max(0, Math.min(dest.y + dest.height, zone.y + zone.height) - y0) };
      })()
    : dest;
  return { clip, image: { x: dest.x - offsetX * sx, y: dest.y - offsetY * sy, width: source.width * sx, height: source.height * sy } };
}

export function UpscaleView({ actions }: { actions?: ReactNode }) {
  const source = useUpscale((state) => state.source);
  const settings = useUpscale((state) => state.settings);
  const result = useUpscale((state) => state.result);
  const zoom = useUpscale((state) => state.zoom);
  const compare = useUpscale((state) => state.compare);
  const splitAt = useUpscale((state) => state.splitAt);
  const status = useUpscale((state) => state.status);
  const beforeUrl = useObjectUrl(source?.blob);
  const afterUrl = useObjectUrl(result?.blob);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const cropEditing = useUpscale((state) => state.cropEditing);
  const busy = useUpscale((state) => state.phase === 'processing');
  const area = useSize(scroller, cropEditing);
  const [contentLeft, setContentLeft] = useState(0);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  // Sin plan (falta elegir qué hacer con la proporción) se enseña el original tal cual.
  const plan =
    result?.plan ??
    (source ? (planFor(source, settings) ?? { width: source.width, height: source.height, crop: null, src: { x: 0, y: 0, width: source.width, height: source.height }, place: null, fill: [0, 0, 0, 0] as [number, number, number, number], reshaped: false, moved: false }) : null);
  const outW = plan?.width ?? source?.width ?? 1;
  const outH = plan?.height ?? source?.height ?? 1;
  const ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const scale = zoom === 'fit' ? Math.min((area.width - 16) / outW, (area.height - 16) / outH) : zoom / ratio;
  const cssW = Math.max(1, outW * (scale > 0 ? scale : 1));
  const cssH = Math.max(1, outH * (scale > 0 ? scale : 1));
  // Al 100 % o más, sin suavizado: se ven los píxeles reales de cada imagen.
  const crisp = scale * ratio >= 1;
  const showSplit = result !== null && compare;

  const measure = useCallback(() => {
    const box = scroller.current?.getBoundingClientRect();
    const inner = content.current?.getBoundingClientRect();
    if (box && inner) setContentLeft(inner.left - box.left);
  }, []);
  useLayoutEffect(measure, [measure, cssW, cssH, area.width, area.height, result, zoom]);

  const splitX = Math.min(cssW, Math.max(0, area.width * splitAt - contentLeft));
  const setSplit = (value: number) => useUpscale.setState({ splitAt: Math.min(1, Math.max(0, value)) });

  const onGripMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = scroller.current?.getBoundingClientRect();
    if (box) setSplit((event.clientX - box.left) / box.width);
  };
  const onGripKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.shiftKey ? 0.1 : 0.02;
    setSplit(splitAt + (event.key === 'ArrowRight' ? step : -step));
  };
  // Arrastrar la imagen la mueve (además de las barras y las flechas del teclado).
  const onPanStart = (event: PointerEvent<HTMLDivElement>) => {
    const element = scroller.current;
    if (!element || event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPanMove = (event: PointerEvent<HTMLDivElement>) => {
    const element = scroller.current;
    const start = drag.current;
    if (!element || !start) return;
    element.scrollLeft = start.left - (event.clientX - start.x);
    element.scrollTop = start.top - (event.clientY - start.y);
  };
  const onPanEnd = () => {
    drag.current = null;
  };

  const before = source && plan ? beforeBox(source, plan) : null;
  const k = cssW / outW;

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-upscale="vista">
      <div className="photo-toolbar">
        <div role="group" aria-label={t.upscale.view.zoom} className="flex gap-1">
          {ZOOMS.map(([value, label]) => (
            <button key={String(value)} type="button" aria-pressed={zoom === value} disabled={cropEditing} className={cn('panel-action', zoom === value && 'chip-active')} data-upscale-zoom={value} onClick={() => useUpscale.setState({ zoom: value })}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" aria-pressed={showSplit} disabled={!result || cropEditing} className={cn('panel-action', showSplit && 'chip-active')} data-upscale="comparar" onClick={() => useUpscale.setState({ compare: !compare })}>
          <Columns2 size={15} aria-hidden />
          {t.upscale.view.compare}
        </button>
        {actions}
      </div>
      <div className="photo-stage relative min-h-0 flex-1" role="region" aria-label={t.upscale.view.label}>
        {cropEditing && source ? (
          <>
            <UpscaleCropStage disabled={busy} />
            <span className="photo-badge left-2">{t.upscale.view.cropping}</span>
          </>
        ) : (
        <>
        <div
          ref={scroller}
          tabIndex={0}
          aria-label={t.upscale.view.hint}
          className="absolute inset-0 grid overflow-auto"
          data-upscale="desplazar"
          onScroll={measure}
        >
          <div
            ref={content}
            className="checker relative m-auto flex-none cursor-grab touch-none"
            style={{ width: cssW, height: cssH }}
            onPointerDown={onPanStart}
            onPointerMove={onPanMove}
            onPointerUp={onPanEnd}
            onPointerCancel={onPanEnd}
          >
            {afterUrl && result && (
              <img src={afterUrl} alt="" draggable={false} decoding="async" data-upscale="despues" className="absolute inset-0 block h-full w-full max-w-none select-none" style={{ imageRendering: crisp ? 'pixelated' : 'auto' }} />
            )}
            {beforeUrl && before && (!result || showSplit) && (
              <div className="absolute inset-0 overflow-hidden" style={showSplit ? { clipPath: `inset(0 ${Math.max(0, cssW - splitX)}px 0 0)` } : undefined}>
                <div className="absolute overflow-hidden" style={{ left: before.clip.x * k, top: before.clip.y * k, width: before.clip.width * k, height: before.clip.height * k }}>
                  <img
                    src={beforeUrl}
                    alt=""
                    draggable={false}
                    decoding="async"
                    data-upscale="antes"
                    className="absolute block max-w-none select-none"
                    style={{
                      left: (before.image.x - before.clip.x) * k,
                      top: (before.image.y - before.clip.y) * k,
                      width: before.image.width * k,
                      height: before.image.height * k,
                      imageRendering: crisp ? 'pixelated' : 'auto',
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
        {showSplit && (
          <>
            <div aria-hidden className="split-divider" style={{ left: Math.min(area.width, contentLeft + splitX), top: 0, height: '100%' }} />
            <span className="photo-badge left-2">{t.upscale.view.before}</span>
            <span className="photo-badge right-2">{t.upscale.view.after}</span>
            <button
              type="button"
              aria-label={t.upscale.view.position}
              className="split-grip"
              data-upscale="division"
              style={{ left: Math.min(area.width, contentLeft + splitX), top: '50%' }}
              onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
              onPointerMove={onGripMove}
              onKeyDown={onGripKey}
            />
          </>
        )}
        {!result && status === 'ready' && <span className="photo-badge left-2">{t.upscale.view.original}</span>}
        {!result && status === 'ready' && (
          <p className="photo-status" data-upscale="vacio">
            {t.upscale.view.empty}
          </p>
        )}
        </>
        )}
      </div>
    </div>
  );
}
