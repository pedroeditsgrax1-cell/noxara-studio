// Barra del modo foto: comparar con el original y volver al diseño.
import { Check, Columns2, Eye } from 'lucide-react';
import { useEffect, useId, type KeyboardEvent } from 'react';
import { t } from '../../i18n/es-MX';
import { exitPhotoMode } from '../../state/photo/actions';
import { retouchEscape, retouchKey } from '../retouch/keys';
import { useRetouch } from '../../state/retouch/store';
import { usePhoto } from '../../state/photo/store';
import { setErase, useErase } from '../../state/erase/store';
import { cn } from '../../ui/cn';

/** Escribiendo en un campo. Un deslizador o una casilla no cuentan: ahí Esc y O siguen valiendo. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !['range', 'checkbox', 'radio', 'button'].includes(target.type);
  return target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Atajos del modo foto: Esc sale, O mantenida enseña el original, [ y ] cambian el pincel. */
export function usePhotoKeys(): void {
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      // Con un diálogo, un menú o el selector de temas abiertos, Esc y el resto son suyos.
      if (document.querySelector('dialog[open], [role="menu"], .theme-popover')) return;
      const target = event.target;
      if (target instanceof Element && target.closest('[role="dialog"], [role="menu"], [role="listbox"]')) return;
      if (event.key === 'Escape') {
        if (isTyping(target)) return;
        event.preventDefault();
        // En «Eliminar objetos» Esc deshace primero lo que está a medias.
        if (usePhoto.getState().tool === 'retouch' && retouchEscape()) return;
        exitPhotoMode();
        return;
      }
      if (usePhoto.getState().tool === 'retouch' && !isTyping(target) && !event.ctrlKey && !event.metaKey && retouchKey(event)) {
        event.preventDefault();
        return;
      }
      if (isTyping(target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'o' || event.key === 'O') {
        event.preventDefault();
        if (!event.repeat) usePhoto.setState({ holdOriginal: true });
      }
      if ((event.key === '[' || event.key === ']') && usePhoto.getState().tool === 'mask') {
        event.preventDefault();
        const { brush } = usePhoto.getState();
        const size = Math.min(60, Math.max(1, brush.size + (event.key === ']' ? 2 : -2)));
        usePhoto.setState({ brush: { ...brush, size } });
      }
      // Borrador: [ y ] cambian el pincel; X alterna entre borrar y recuperar.
      if (usePhoto.getState().tool === 'erase') {
        const erase = useErase.getState();
        if (event.key === '[' || event.key === ']') {
          event.preventDefault();
          setErase({ size: Math.min(60, Math.max(1, erase.size + (event.key === ']' ? 2 : -2))) });
        } else if (event.key === 'x' || event.key === 'X') {
          event.preventDefault();
          setErase({ restore: !erase.restore });
        }
      }
    };
    const onKeyUp = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'o' || event.key === 'O') usePhoto.setState({ holdOriginal: false });
    };
    const onBlur = () => usePhoto.setState({ holdOriginal: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
}

function HoldOriginal() {
  const hold = usePhoto((state) => state.holdOriginal);
  const set = (value: boolean) => usePhoto.setState({ holdOriginal: value });
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!event.repeat) set(true);
  };
  const onKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === ' ' || event.key === 'Enter') set(false);
  };
  return (
    <button
      type="button"
      aria-pressed={hold}
      title={t.photo.compare.holdHint}
      className="panel-action"
      data-photo="original"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        set(true);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={() => set(false)}
    >
      <Eye size={15} aria-hidden />
      {t.photo.compare.hold}
    </button>
  );
}

export function PhotoToolbar() {
  const split = usePhoto((state) => state.split);
  const splitAt = usePhoto((state) => state.splitAt);
  const tool = usePhoto((state) => state.tool);
  const id = useId();
  const preview = useRetouch((state) => state.preview);
  const compare = useRetouch((state) => state.compare);
  // Al eliminar objetos la división compara el antes y el después del resultado en revisión.
  if (tool === 'retouch') {
    return (
      <div className="photo-toolbar">
        <HoldOriginal />
        <button
          type="button"
          aria-pressed={compare && preview !== null}
          disabled={!preview}
          className={cn('panel-action', compare && preview && 'chip-active')}
          onClick={() => useRetouch.setState({ compare: !compare })}
        >
          <Columns2 size={15} aria-hidden />
          {t.retouch.compare}
        </button>
        <DoneButton />
      </div>
    );
  }
  const canSplit = tool === 'adjust' || tool === 'mask';
  return (
    <div className="photo-toolbar">
      <HoldOriginal />
      <button
        type="button"
        aria-pressed={split && canSplit}
        disabled={!canSplit}
        className={cn('panel-action', split && canSplit && 'chip-active')}
        onClick={() => usePhoto.setState({ split: !split })}
      >
        <Columns2 size={15} aria-hidden />
        {t.photo.compare.split}
      </button>
      {split && canSplit && (
        <div className="flex min-w-32 items-center gap-1">
          <label htmlFor={id} className="sr-only">
            {t.photo.compare.splitPosition}
          </label>
          <input
            id={id}
            type="range"
            min={0}
            max={100}
            value={Math.round(splitAt * 100)}
            className="w-28 accent-highlight"
            onChange={(event) => usePhoto.setState({ splitAt: Number(event.target.value) / 100 })}
          />
        </div>
      )}
      <DoneButton />
    </div>
  );
}

export function DoneButton() {
  return (
    <button
      type="button"
      title={t.photo.doneHint}
      data-photo="listo"
      className="ml-auto inline-flex min-h-8 items-center gap-1.5 bg-invert px-3 text-sm font-medium text-invert-accent hover:bg-invert-hover hover:text-on-invert"
      onClick={exitPhotoMode}
    >
      <Check size={15} aria-hidden />
      {t.photo.done}
    </button>
  );
}
