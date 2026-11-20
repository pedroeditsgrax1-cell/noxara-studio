// Formato dibujado como una hoja con su proporción real.
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '../../i18n/es-MX';

interface SheetProps {
  width: number;
  height: number;
  /** Lado mayor de la hoja, en píxeles de pantalla. */
  box?: number;
}

export function Sheet({ width, height, box = 104 }: SheetProps) {
  const scale = box / Math.max(width, height);
  return (
    <span
      aria-hidden
      className="sheet block"
      style={{ width: Math.max(14, width * scale), height: Math.max(14, height * scale) }}
    />
  );
}

interface SheetButtonProps extends SheetProps {
  label: string;
  detail: string;
  disabled?: boolean;
  onClick: () => void;
  children?: ReactNode;
}

/**
 * Un formato para crear un diseño nuevo. Mejora, bloque 4: lleva un «+ Nuevo» sobre la hoja en
 * blanco para que no se confunda con un proyecto reciente (que muestra su miniatura).
 */
export function SheetButton({ label, detail, disabled, onClick, children, ...sheet }: SheetButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="sheet-button relative flex w-36 flex-none flex-col items-start gap-3 text-left disabled:text-disabled"
      data-formato-nuevo=""
    >
      <span className="relative flex h-[108px] items-end">
        {children ?? <Sheet {...sheet} />}
        <span className="sheet-new" aria-hidden>
          <Plus size={12} />
          {t.create.newBadge}
        </span>
      </span>
      <span>
        <span className="block text-sm leading-tight font-medium">
          <span className="sr-only">{t.create.newPrefix} </span>
          {label}
        </span>
        <span className="mt-0.5 block text-xs text-muted">{detail}</span>
      </span>
    </button>
  );
}
