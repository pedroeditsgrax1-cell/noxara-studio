// El engranaje: abre el selector de temas. Es el único engranaje de la app.
// El clic fuera se escucha sin capa que lo tape, así que ese mismo clic sigue su camino.
import { Settings } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { cn } from '../../ui/cn';
import { ThemeOptions } from './ThemeOptions';

const GAP = 4;
const MARGIN = 8;
const WIDTH = 432;

interface PanelBox {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

function panelBox(anchor: DOMRect): PanelBox {
  const width = Math.min(WIDTH, window.innerWidth - MARGIN * 2);
  const top = anchor.bottom + GAP;
  return {
    top,
    left: Math.max(MARGIN, Math.min(anchor.right - width, window.innerWidth - width - MARGIN)),
    width,
    maxHeight: window.innerHeight - top - MARGIN,
  };
}

interface ThemeGearProps {
  className?: string;
  /** Mejora, bloque 4: clase del nombre visible («Temas») junto al engranaje, donde quepa. */
  labelClassName?: string;
  /** Se llama al cerrarse: el editor devuelve el foco al texto que estaba en edición. */
  onClosed?: () => void;
}

export function ThemeGear({ className, labelClassName, onClosed }: ThemeGearProps) {
  // La posición se calcula antes de abrir: el selector nace en su sitio y un clic rápido
  // nunca cae fuera mientras se coloca.
  const [box, setBox] = useState<PanelBox | null>(null);
  const open = box !== null;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const id = useId();

  const close = (returnFocus: boolean) => {
    setBox(null);
    if (returnFocus) buttonRef.current?.focus();
    onClosed?.();
  };

  const place = () => {
    if (buttonRef.current) setBox(panelBox(buttonRef.current.getBoundingClientRect()));
  };

  useLayoutEffect(() => {
    if (open) panelRef.current?.querySelector<HTMLElement>('input:checked')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) close(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(true);
    };
    const onScroll = (event: Event) => {
      if (!panelRef.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  // Con Tab, al salir del selector se cierra; si no, quedaría abierto y sin foco.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && !event.currentTarget.contains(next) && next !== buttonRef.current) close(false);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={t.theme.open}
        title={t.theme.open}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={cn(
          'inline-flex h-9 min-w-9 flex-none items-center justify-center gap-1.5 transition-colors duration-150',
          labelClassName && 'bar-labelled',
          className,
        )}
        onClick={() => (open ? close(false) : place())}
        data-temas=""
      >
        <Settings size={18} aria-hidden />
        {labelClassName && (
          <span className={labelClassName} aria-hidden>
            {t.theme.open}
          </span>
        )}
      </button>
      {box &&
        createPortal(
          <div
            ref={panelRef}
            id={id}
            role="dialog"
            aria-label={t.theme.title}
            style={box}
            className="theme-popover animate-pop"
            onBlur={onBlur}
          >
            <p className="panel-heading">{t.theme.title}</p>
            <ThemeOptions />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 flex-1 text-xs text-muted">{t.theme.onlyInterface}</p>
              <Link to={paths.settings} className="text-xs font-medium text-highlight underline" onClick={() => close(false)}>
                {t.theme.settingsLink}
              </Link>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
