import { AlertCircle, Check, X } from 'lucide-react';
import { useEffect } from 'react';
import { t } from '../i18n/es-MX';
import { useToasts, type Toast } from '../state/toasts';
import { IconButton } from './Button';

const DURATION_MS = 6000;

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToasts((state) => state.dismiss);

  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [dismiss, toast.id]);

  const Icon = toast.kind === 'error' ? AlertCircle : Check;
  return (
    <li
      role={toast.kind === 'error' ? 'alert' : undefined}
      className="animate-rise flex items-start gap-3 border border-accent bg-tint-strong py-2 pr-1 pl-3 text-sm"
    >
      <Icon
        size={16}
        aria-hidden
        className={`mt-1.5 flex-none ${toast.kind === 'error' ? 'text-soft' : 'text-highlight'}`}
      />
      <p className="flex-1 py-1">{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          className="px-2 py-1 font-medium text-highlight hover:text-content"
          onClick={() => {
            toast.action?.run();
            dismiss(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      )}
      <IconButton label={t.common.close} className="size-7!" onClick={() => dismiss(toast.id)}>
        <X size={14} aria-hidden />
      </IconButton>
    </li>
  );
}

export function Toasts() {
  const toasts = useToasts((state) => state.toasts);
  return (
    <ol
      aria-live="polite"
      className="fixed right-4 bottom-20 left-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-96 md:bottom-4"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </ol>
  );
}
