import { X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { t } from '../i18n/es-MX';
import { IconButton } from './Button';
import { cn } from './cn';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  /** Acciones fijas al pie (siempre visibles aunque el contenido tenga desplazamiento). */
  footer?: ReactNode;
}

// Usa <dialog> nativo: atrapa el foco, cierra con Esc y lo devuelve al abrir origen.
export function Dialog({ title, onClose, children, wide, footer }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Efecto de layout: cierra antes de quitar el nodo, y así el navegador devuelve el foco.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        // Un clic en el fondo cierra; dentro del panel no.
        if (event.target === ref.current) onClose();
      }}
      className={cn('w-[calc(100%-2rem)] p-0', wide ? 'max-w-3xl' : 'max-w-md')}
    >
      <div className={cn('animate-rise border border-accent bg-tint', footer ? 'dialog-frame' : null)}>
        <div className="flex flex-none items-start justify-between gap-4 border-b border-line py-3 pr-2 pl-5">
          <h2 id={titleId} className="pt-1.5 text-base font-semibold">
            {title}
          </h2>
          <IconButton label={t.common.close} onClick={onClose}>
            <X size={18} aria-hidden />
          </IconButton>
        </div>
        <div className={cn('p-5', footer ? 'dialog-body' : null)}>{children}</div>
        {/* Mejora, bloque 4: el botón principal queda fijo abajo, siempre a la vista. */}
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </dialog>
  );
}
