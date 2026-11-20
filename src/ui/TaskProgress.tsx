// Aviso fijo de una tarea larga, con su avance y un botón para cancelarla.
import { LoaderCircle, X } from 'lucide-react';
import { useTask } from '../state/task';

export function TaskProgress() {
  const label = useTask((state) => state.label);
  const cancel = useTask((state) => state.cancel);
  const cancelLabel = useTask((state) => state.cancelLabel);
  if (label === null) return null;
  return (
    <div
      role="status"
      className="animate-rise fixed right-4 bottom-36 left-4 z-50 flex items-center gap-3 border border-accent bg-tint-strong py-2 pr-1 pl-3 text-sm sm:left-auto sm:w-96 md:bottom-20"
    >
      <LoaderCircle size={16} aria-hidden className="flex-none animate-spin text-highlight" />
      <p className="flex-1 tabular-nums" data-task="avance">
        {label}
      </p>
      {cancel && (
        <button type="button" className="inline-flex items-center gap-1 px-2 py-1 font-medium text-highlight hover:text-content" onClick={cancel}>
          <X size={14} aria-hidden />
          {cancelLabel}
        </button>
      )}
    </div>
  );
}
