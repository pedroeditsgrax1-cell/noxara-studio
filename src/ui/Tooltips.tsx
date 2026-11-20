// Mejora, bloque 4: nombre visible de los botones de solo icono. Al pasar el ratón (o llegar con el
// teclado) aparece una etiqueta con su nombre; con el dedo, al mantenerlo pulsado (y entonces ese
// toque no activa el botón). Un solo componente para toda la app: mira el nombre accesible del
// botón (`aria-label`), así que cualquier botón nuevo con nombre la tiene sin hacer nada.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const SHOW_DELAY = 450;
const TOUCH_HOLD = 500;
const TOUCH_SHOW = 1600;
const GAP = 6;
const MARGIN = 8;

/** Lo que cuenta como botón de solo icono: con nombre accesible y sin texto propio visible. */
const SELECTOR = 'button[aria-label], a[aria-label], [role="button"][aria-label], [role="tab"][aria-label], [data-tip]';

function tipFor(element: Element): string | null {
  const explicit = element.getAttribute('data-tip');
  if (explicit) return explicit;
  const label = element.getAttribute('aria-label')?.trim();
  if (!label) return null;
  // Si ya enseña su nombre (casi) entero, no hace falta.
  const visible = (element instanceof HTMLElement ? element.innerText : '').replace(/\s+/g, ' ').trim();
  if (visible !== '' && visible.length >= label.length * 0.6) return null;
  return label;
}

function findTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element)) return null;
  const element = node.closest<HTMLElement>(SELECTOR);
  if (!element || element.closest('[data-sin-etiqueta]')) return null;
  return element;
}

interface Tip {
  text: string;
  anchor: DOMRect;
}

export function Tooltips() {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef(0);
  const current = useRef<HTMLElement | null>(null);
  const suppressClick = useRef(false);
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    // El `title` nativo saldría además del nuestro: se guarda mientras se muestra la etiqueta.
    const hideTitle = (element: HTMLElement) => {
      const title = element.getAttribute('title');
      if (title !== null) {
        element.dataset.titulo = title;
        element.removeAttribute('title');
      }
    };
    const restoreTitle = (element: HTMLElement | null) => {
      if (element?.dataset.titulo !== undefined) {
        element.setAttribute('title', element.dataset.titulo);
        delete element.dataset.titulo;
      }
    };
    const hide = () => {
      window.clearTimeout(timer.current);
      restoreTitle(current.current);
      current.current = null;
      setTip(null);
    };
    const show = (element: HTMLElement) => {
      const text = tipFor(element);
      if (!text || !element.isConnected) return;
      setTip({ text, anchor: element.getBoundingClientRect() });
    };
    const schedule = (element: HTMLElement, delay: number) => {
      if (current.current === element) return;
      hide();
      if (!tipFor(element)) return;
      current.current = element;
      hideTitle(element);
      timer.current = window.setTimeout(() => show(element), delay);
    };

    const onOver = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const element = findTarget(event.target);
      if (element) schedule(element, SHOW_DELAY);
      else if (current.current) hide();
    };
    const onOut = (event: PointerEvent) => {
      if (!current.current || event.pointerType === 'touch') return;
      const next = event.relatedTarget;
      if (next instanceof Node && current.current.contains(next)) return;
      hide();
    };
    const onFocus = (event: FocusEvent) => {
      const element = findTarget(event.target);
      if (element && element.matches(':focus-visible')) schedule(element, SHOW_DELAY);
    };
    const onBlur = () => hide();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && current.current) hide();
    };
    // Con el dedo: mantener pulsado muestra el nombre.
    let hold: { element: HTMLElement; x: number; y: number; timer: number } | null = null;
    const onDown = (event: PointerEvent) => {
      // Un toque nuevo nunca hereda el «no actives» de un mantener pulsado anterior (tras él el
      // navegador no siempre manda clic).
      suppressClick.current = false;
      if (event.pointerType !== 'touch') {
        if (current.current) hide();
        return;
      }
      const element = findTarget(event.target);
      if (!element || !tipFor(element)) return;
      if (hold) window.clearTimeout(hold.timer);
      hold = {
        element,
        x: event.clientX,
        y: event.clientY,
        timer: window.setTimeout(() => {
          hide();
          current.current = element;
          hideTitle(element);
          show(element);
          suppressClick.current = true;
          timer.current = window.setTimeout(hide, TOUCH_SHOW);
        }, TOUCH_HOLD),
      };
    };
    const onMove = (event: PointerEvent) => {
      if (hold && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 10) {
        window.clearTimeout(hold.timer);
        hold = null;
      }
    };
    const onUp = () => {
      if (hold) window.clearTimeout(hold.timer);
      hold = null;
    };
    // Tras mantener pulsado para leer el nombre, ese toque no activa el botón.
    const onClick = (event: MouseEvent) => {
      if (!suppressClick.current) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    };
    const onContext = (event: Event) => {
      if (hold || suppressClick.current) {
        if (findTarget(event.target)) event.preventDefault();
      }
    };
    document.addEventListener('pointerover', onOver, true);
    document.addEventListener('pointerout', onOut, true);
    document.addEventListener('focusin', onFocus, true);
    document.addEventListener('focusout', onBlur, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onUp, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('contextmenu', onContext, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      hide();
      document.removeEventListener('pointerover', onOver, true);
      document.removeEventListener('pointerout', onOut, true);
      document.removeEventListener('focusin', onFocus, true);
      document.removeEventListener('focusout', onBlur, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerup', onUp, true);
      document.removeEventListener('pointercancel', onUp, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('contextmenu', onContext, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, []);

  // Se coloca debajo del botón (o encima si no cabe), sin salirse de la pantalla.
  useEffect(() => {
    if (!tip || !ref.current) {
      setPlace(null);
      return;
    }
    const box = ref.current.getBoundingClientRect();
    const { anchor } = tip;
    let top = anchor.bottom + GAP;
    if (top + box.height > window.innerHeight - MARGIN) top = anchor.top - GAP - box.height;
    const left = Math.min(window.innerWidth - box.width - MARGIN, Math.max(MARGIN, anchor.left + anchor.width / 2 - box.width / 2));
    setPlace({ left, top: Math.max(MARGIN, top) });
  }, [tip]);

  if (!tip) return null;
  // Dentro de un <dialog> abierto la etiqueta debe ir en su capa superior: se pinta en él.
  const host = document.querySelector('dialog[open]') ?? document.body;
  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className="app-tooltip"
      style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: 'hidden' }}
      data-etiqueta=""
      data-colocada={place ? '' : undefined}
    >
      {tip.text}
    </div>,
    host,
  );
}
