// Entrada al modo foto desde el inspector. Dice si la foto ya tiene ediciones. También lleva
// directo a «Mejorar y ampliar» (Etapa 6), «Quitar fondo» y «Expandir imagen» (Etapa 7), que son
// herramientas más del modo foto, y al apartado de herramientas IA.
import { Expand, ImageUpscale, Scissors, SlidersHorizontal, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { paths } from '../../app/paths';
import { effectiveEdit, type PhotoEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { enterPhotoMode } from '../../state/photo/actions';
import type { PhotoTarget } from '../../state/photo/store';

export function EditPhotoButton({ target, edit, disabled }: { target: PhotoTarget; edit: PhotoEdit | null | undefined; disabled: boolean }) {
  const edited = effectiveEdit(edit) !== null;
  return (
    <div className="grid gap-1">
      <button type="button" className="panel-action" disabled={disabled} data-photo="editar" onClick={() => enterPhotoMode(target)}>
        <SlidersHorizontal size={15} aria-hidden />
        {t.photo.enter}
      </button>
      <button type="button" className="panel-action" disabled={disabled} data-photo="ampliar" onClick={() => enterPhotoMode(target, 'upscale')}>
        <ImageUpscale size={15} aria-hidden />
        {t.upscale.title}
      </button>
      <div className="grid grid-cols-2 gap-1">
        <button type="button" className="panel-action" disabled={disabled} data-photo="quitar-fondo" onClick={() => enterPhotoMode(target, 'background')}>
          <Scissors size={15} aria-hidden />
          {t.matte.title}
        </button>
        <button type="button" className="panel-action" disabled={disabled} data-photo="expandir" onClick={() => enterPhotoMode(target, 'expand')}>
          <Expand size={15} aria-hidden />
          {t.photo.tools.expand}
        </button>
      </div>
      <p className="text-xs text-soft">{edited ? t.photo.edited : t.photo.enterHint}</p>
      <Link to={paths.aiTools} className="panel-link justify-self-start" data-photo="herramientas-ia">
        <Sparkles size={13} aria-hidden />
        {t.ai.editorLink}
      </Link>
    </div>
  );
}
