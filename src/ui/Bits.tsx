// Piezas pequeñas de la identidad y de las pantallas.
import { useMemo, type ReactNode } from 'react';
import { svgDataUrl } from '../core/preview/svg';
import { cn } from './cn';

import { NoxaraMark } from '../brand/Marks';

/** El símbolo vive con el resto del logo (mejora, bloque 3). */
export { NoxaraMark };

export function SectionLabel({ children, as: Tag = 'h2' }: { children: ReactNode; as?: 'h2' | 'h3' | 'p' }) {
  return <Tag className="rule-label">{children}</Tag>;
}

interface PageHeaderProps {
  title: string;
  lead?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, lead, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pt-6 pb-6 md:pt-10">
      <div className="min-w-0">
        <h1 className="gradient-title text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
        {lead && <p className="mt-2 max-w-xl text-sm text-muted">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-[1600px] px-4 pb-16 md:px-8', className)}>{children}</div>;
}

/** Pantalla de carga (bloque 3): el símbolo «respira» mientras tanto (quieto con «reducir movimiento»). */
export function LoadingState({ label }: { label: string }) {
  return (
    <p role="status" className="loading-state">
      <NoxaraMark size={40} className="loading-mark" />
      <span>{label}</span>
    </p>
  );
}

interface EmptyStateProps {
  title: string;
  body: string;
  children?: ReactNode;
}

/** Estado vacío: dice qué falta y ofrece el siguiente paso. Lleva el símbolo de la marca (bloque 3). */
export function EmptyState({ title, body, children }: EmptyStateProps) {
  return (
    <div className="empty-state" data-estado-vacio="">
      <span className="empty-state-mark" aria-hidden="true">
        <NoxaraMark size={44} />
      </span>
      <div className="flex min-w-0 flex-col items-start gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="max-w-md text-sm text-muted">{body}</p>
        {children && <div className="mt-2 flex flex-wrap gap-2">{children}</div>}
      </div>
    </div>
  );
}

interface ThumbProps {
  svg: string;
  alt?: string;
  className?: string;
}

/** Miniatura SVG generada por la app; siempre como imagen, nunca dentro del DOM. */
export function Thumb({ svg, alt = '', className }: ThumbProps) {
  const src = useMemo(() => svgDataUrl(svg), [svg]);
  return <img src={src} alt={alt} draggable={false} className={className} />;
}
