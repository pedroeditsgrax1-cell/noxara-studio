// Enlace al formulario público del buzón (mejora, bloque 8). En la app de Windows se abre en el
// navegador del sistema (ventanas nuevas van fuera, ver escritorio/src/main.cjs).
import { ExternalLink } from 'lucide-react';
import { FEEDBACK_VIEW_URL } from '../../config/links';
import { t } from '../../i18n/es-MX';

export function FeedbackFallbackLink({ className }: { className?: string }) {
  return (
    <a
      href={FEEDBACK_VIEW_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={className ?? 'inline-flex items-center gap-1.5 text-sm text-highlight underline-offset-2 hover:underline'}
      data-buzon-formulario=""
    >
      <ExternalLink size={14} aria-hidden />
      {t.asistente.fallback}
    </a>
  );
}
