// Modo presentación (Etapa 8): pantalla completa, flechas, Espacio, clic o deslizar con el dedo,
// Esc para salir, número de página, transiciones reales y vista del presentador con notas.
// Las diapositivas son imágenes dibujadas con el motor del PNG: se ven igual que lo exportado.
import { ChevronLeft, ChevronRight, MonitorPlay, PanelRight, Volume2, VolumeX, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { documentAudioItems } from '../../core/animation/media';
import type { NoxaraDocument, Page } from '../../core/document/model';
import { PROJECTION_BACKDROP } from '../../core/present/stage';
import { transitionPlan, type Direction } from '../../core/present/transitions';
import { t } from '../../i18n/es-MX';
import { useEditor } from '../../state/editor/store';
import { prefersReducedMotion, stopPresentation, usePresent } from '../../state/present';
import { cn } from '../../ui/cn';
import { SlideCache, screenScale } from './slides';
import { MotionPlayer } from './motion';
import { PageSound } from './sound';
import { pageIsAnimated } from '../../core/animation/evaluate';

/** Las capas llevan el fondo de la proyección: la que entra tapa del todo a la que sale. */
const BACKDROP = { background: PROJECTION_BACKDROP };
const SWIPE_MIN = 50;
const CONTROLS_IDLE_MS = 2500;
/** No se espera más que esto a que una imagen esté lista antes de animar. */
const DECODE_WAIT_MS = 400;

const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N']);
const PREVIOUS_KEYS = new Set(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P']);

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

async function decoded(image: HTMLImageElement): Promise<void> {
  await Promise.race([image.decode().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, DECODE_WAIT_MS))]);
}

export default function Presentation() {
  // Se presenta el documento tal como estaba al empezar.
  const doc = useMemo(() => useEditor.getState().doc as NoxaraDocument, []);
  const total = doc.pages.length;
  const startIndex = useMemo(() => Math.min(usePresent.getState().startIndex, total - 1), [total]);
  const presenter = usePresent((state) => state.presenter);
  const [index, setIndex] = useState(startIndex);
  const [controls, setControls] = useState(true);
  const [animating, setAnimating] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [, setRendered] = useState(0);
  const startedAt = useRef(Date.now());
  const rootRef = useRef<HTMLDivElement>(null);
  const layerA = useRef<HTMLDivElement>(null);
  const layerB = useRef<HTMLDivElement>(null);
  const imageA = useRef<HTMLImageElement>(null);
  const imageB = useRef<HTMLImageElement>(null);
  // Etapa 9: las páginas con animaciones o vídeos se reproducen en un lienzo encima de la imagen.
  const motionA = useRef<HTMLCanvasElement>(null);
  const motionB = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef<MotionPlayer | null>(null);
  // Etapa 10: el sonido del diseño (pistas y vídeos) suena con cada página, como en el vídeo.
  const soundRef = useRef<PageSound | null>(null);
  const hasSound = useMemo(() => documentAudioItems(doc).length > 0, [doc]);
  const [muted, setMuted] = useState(false);
  const front = useRef<0 | 1>(0);
  const animations = useRef<Animation[]>([]);
  const indexRef = useRef(startIndex);
  const queue = useRef(Promise.resolve());
  const cacheRef = useRef<SlideCache | null>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);

  const layerOf = (which: 0 | 1) => (which === 0 ? layerA.current : layerB.current);
  const imageOf = (which: 0 | 1) => (which === 0 ? imageA.current : imageB.current);

  /** Pone en una capa la mejor imagen que haya de la página (o la deja vacía al final). */
  const fill = useCallback((which: 0 | 1, page: Page | undefined) => {
    const image = which === 0 ? imageA.current : imageB.current;
    const cache = cacheRef.current;
    if (!image) return;
    image.dataset.pagina = page?.id ?? 'fin';
    if (!page || !cache) {
      image.removeAttribute('src');
      image.hidden = true;
      return;
    }
    image.hidden = false;
    const src = cache.best(page);
    if (image.getAttribute('src') !== src) image.src = src;
    image.dataset.lista = cache.ready(page) ? 'true' : 'false';
  }, []);

  /** Reproduce la página en el lienzo de su capa si se mueve; si no, deja la imagen quieta. */
  const animate = useCallback(async (which: 0 | 1, page: Page | undefined) => {
    const canvas = which === 0 ? motionA.current : motionB.current;
    const motion = motionRef.current;
    if (!canvas) return;
    if (!page || !motion || !pageIsAnimated(page)) {
      // La página anterior deja de moverse: su último fotograma se queda en su lienzo.
      motion?.stop();
      canvas.hidden = true;
      return;
    }
    const started = await motion.start(page, canvas);
    // Mejora, bloque 4: un arranque viejo (de un reproductor ya sustituido, por ejemplo el que el
    // modo estricto crea dos veces) que termina tarde ya no oculta el lienzo del que sí vale.
    if (motionRef.current !== motion) return;
    canvas.hidden = !started;
  }, []);

  // La caché vive lo que dura la presentación (se crea en el efecto: el modo estricto lo repite).
  useEffect(() => {
    const cache = new SlideCache(doc, screenScale(doc));
    cacheRef.current = cache;
    const motion = new MotionPlayer(doc, screenScale(doc), prefersReducedMotion());
    motionRef.current = motion;
    const sound = new PageSound(doc);
    soundRef.current = sound;
    const stop = cache.onReady((page) => {
      // Si la página que se ve acaba de dibujarse, se cambia la vista previa por la imagen real.
      const shown = front.current;
      if ((shown === 0 ? imageA.current : imageB.current)?.dataset.pagina === page.id) fill(shown, page);
      setRendered((value) => value + 1);
    });
    const at = indexRef.current;
    fill(front.current, doc.pages[at]);
    void animate(front.current, doc.pages[at]).then(() => sound.play(at));
    cache.want([doc.pages[at], doc.pages[at + 1], doc.pages[at - 1]]);
    return () => {
      stop();
      cache.dispose();
      motion.dispose();
      sound.dispose();
      if (cacheRef.current === cache) cacheRef.current = null;
      if (motionRef.current === motion) motionRef.current = null;
      if (soundRef.current === sound) soundRef.current = null;
    };
  }, [doc, fill, animate]);

  // ---- Navegación con transición ----

  const show = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(total, target));
      const from = indexRef.current;
      if (clamped === from) return;
      indexRef.current = clamped;
      setIndex(clamped);
      // «Cambiando» desde ya: incluye la espera a que la imagen esté lista.
      setAnimating(true);
      const direction: Direction = clamped > from ? 1 : -1;
      // Lo que esté animándose termina al instante: pulsar rápido nunca deja dos a medias.
      for (const animation of animations.current) animation.finish();
      animations.current = [];
      queue.current = queue.current.then(async () => {
        if (indexRef.current !== clamped) return;
        const outgoing = front.current;
        const incoming: 0 | 1 = outgoing === 0 ? 1 : 0;
        const page = doc.pages[clamped];
        fill(incoming, page);
        cacheRef.current?.want([page, doc.pages[clamped + direction], doc.pages[clamped - direction]]);
        const incomingImage = imageOf(incoming);
        if (incomingImage && page) await decoded(incomingImage);
        // Si la página se mueve, su animación empieza con la transición (como en el vídeo).
        await animate(incoming, page);
        if (indexRef.current !== clamped) return;
        // Y su sonido también (al final de la presentación, silencio).
        void soundRef.current?.play(clamped);
        const inLayer = layerOf(incoming);
        const outLayer = layerOf(outgoing);
        if (!inLayer || !outLayer) {
          setAnimating(false);
          return;
        }
        // La transición es la de la página a la que se llega; al volver, la de la que se deja.
        const transitionPage = direction === 1 ? page : doc.pages[from];
        const plan = transitionPage ? transitionPlan(transitionPage.transition, direction, prefersReducedMotion()) : null;
        inLayer.style.zIndex = '2';
        outLayer.style.zIndex = '1';
        inLayer.hidden = false;
        inLayer.dataset.frente = 'true';
        delete outLayer.dataset.frente;
        front.current = incoming;
        rootRef.current?.setAttribute('data-transicion', plan?.type ?? 'none');
        if (!plan) {
          outLayer.hidden = true;
          if (indexRef.current === clamped) setAnimating(false);
          return;
        }
        const timing = { duration: plan.duration, easing: plan.easing };
        const running = [inLayer.animate(plan.incoming, timing)];
        if (plan.outgoing) running.push(outLayer.animate(plan.outgoing, timing));
        animations.current = running;
        await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
        if (front.current === incoming) outLayer.hidden = true;
        if (animations.current === running && indexRef.current === clamped) setAnimating(false);
      });
    },
    // imageOf y layerOf solo leen refs estables.
    [doc, fill, total, animate],
  );

  const next = useCallback(() => show(indexRef.current + 1), [show]);
  const previous = useCallback(() => show(indexRef.current - 1), [show]);

  // ---- Foco, pantalla completa y teclado ----

  useEffect(() => {
    const opener = document.activeElement;
    rootRef.current?.focus();
    const onFullscreen = () => {
      // Salir de la pantalla completa (Esc del navegador) es salir de la presentación.
      if (!document.fullscreenElement && usePresent.getState().fullscreen) stopPresentation();
    };
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreen);
      if (opener instanceof HTMLElement && document.contains(opener)) opener.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Ningún atajo del editor actúa mientras se presenta.
      event.stopPropagation();
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const onButton = target !== null && target !== rootRef.current && target.closest('button') !== null;
      if (event.key === 'Escape') stopPresentation();
      else if ((event.key === ' ' || event.key === 'Enter') && onButton) return;
      else if ((event.key === 'm' || event.key === 'M') && hasSound) setMuted((value) => !value);
      else if (event.key === 'Home') show(0);
      else if (event.key === 'End') show(total - 1);
      else if (NEXT_KEYS.has(event.key)) next();
      else if (PREVIOUS_KEYS.has(event.key)) previous();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [next, previous, show, total, hasSound]);

  useEffect(() => {
    soundRef.current?.setMuted(muted);
  }, [muted]);

  // Los controles se esconden si el ratón no se mueve.
  useEffect(() => {
    if (!controls || presenter) return;
    const timer = window.setTimeout(() => setControls(false), CONTROLS_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [controls, presenter, index]);

  useEffect(() => {
    if (!presenter) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [presenter]);

  // ---- Clic, toque y deslizar ----

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    pointerStart.current = { x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start || event.button > 0) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next();
      else previous();
      return;
    }
    if (Math.hypot(dx, dy) > 10) return;
    // Un toque en el borde izquierdo retrocede; en el resto, avanza.
    const box = event.currentTarget.getBoundingClientRect();
    if (event.clientX < box.left + box.width * 0.2) previous();
    else next();
  };

  const wake = () => {
    if (!controls) setControls(true);
  };

  const page = doc.pages[index];
  const nextPage = doc.pages[index + 1];
  const ended = index >= total;
  const status = ended ? t.present.end : t.present.slide(index + 1, total);
  const nextSrc = nextPage ? cacheRef.current?.best(nextPage) : undefined;

  const controlBar = (
    <div className={cn('present-controls', !controls && !presenter && 'present-controls-hidden')} data-controles="">
      <button type="button" className="present-button" aria-label={t.present.previous} title={t.present.previous} disabled={index === 0} onClick={previous}>
        <ChevronLeft size={20} aria-hidden />
      </button>
      <span className="present-counter" data-contador="">
        {ended ? `${total} / ${total}` : `${index + 1} / ${total}`}
      </span>
      <button type="button" className="present-button" aria-label={t.present.next} title={t.present.next} disabled={ended} onClick={next}>
        <ChevronRight size={20} aria-hidden />
      </button>
      {hasSound && (
        <button
          type="button"
          className="present-button"
          aria-pressed={muted}
          aria-label={t.present.mute}
          title={muted ? t.present.unmute : t.present.mute}
          onClick={() => setMuted((value) => !value)}
          data-silenciar=""
        >
          {muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
        </button>
      )}
      <button
        type="button"
        className="present-button"
        aria-pressed={presenter}
        aria-label={t.present.presenter}
        title={presenter ? t.present.audience : t.present.presenter}
        onClick={() => usePresent.setState({ presenter: !presenter })}
      >
        {presenter ? <MonitorPlay size={18} aria-hidden /> : <PanelRight size={18} aria-hidden />}
      </button>
      <button type="button" className="present-button" aria-label={t.present.exit} title={t.present.exit} onClick={stopPresentation}>
        <X size={20} aria-hidden />
      </button>
    </div>
  );

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={t.present.label}
      tabIndex={-1}
      className={cn('present-root', presenter && 'present-root-presenter', !controls && !presenter && 'present-root-idle')}
      data-presentacion-activa=""
      data-pagina-actual={ended ? 'fin' : index + 1}
      data-animando={animating ? 'true' : 'false'}
      onMouseMove={wake}
    >
      <p className="sr-only" aria-live="polite">
        {status}
      </p>
      {/* El escenario no cambia de sitio al alternar la vista: sus capas no se vuelven a montar. */}
      <div className="present-main">
        <div className="present-stage" style={BACKDROP} data-diapositivas="" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
          <div ref={layerA} className="present-layer" style={BACKDROP} data-capa="0" data-frente="true">
            <img ref={imageA} alt="" draggable={false} className="present-slide" />
            <canvas ref={motionA} className="present-slide present-motion" hidden data-movimiento="0" />
          </div>
          <div ref={layerB} className="present-layer" style={BACKDROP} data-capa="1" hidden>
            <img ref={imageB} alt="" draggable={false} className="present-slide" />
            <canvas ref={motionB} className="present-slide present-motion" hidden data-movimiento="1" />
          </div>
          {ended && (
            <p className="present-end" data-fin="">
              {t.present.end}
            </p>
          )}
        </div>
      </div>
      {presenter ? (
        <aside className="present-side" aria-label={t.present.presenter}>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-soft">{t.present.elapsed}</span>
            <span className="font-semibold tabular-nums" data-tiempo="">
              {formatElapsed(now - startedAt.current)}
            </span>
          </div>
          <div>
            <p className="present-side-label">{t.present.nextUp}</p>
            {nextSrc ? (
              <img src={nextSrc} alt={t.present.slide(index + 2, total)} className="present-next" style={BACKDROP} data-siguiente="" />
            ) : (
              <p className="text-sm text-soft">{t.present.end}</p>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <p className="present-side-label">{t.present.notes}</p>
            <p className="text-base leading-relaxed whitespace-pre-wrap" data-notas="">
              {page?.notes.trim() ? page.notes : t.present.noNotes}
            </p>
          </div>
          {controlBar}
        </aside>
      ) : (
        controlBar
      )}
    </div>
  );
}
