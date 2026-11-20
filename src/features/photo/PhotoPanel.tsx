// Panel derecho del modo foto: los controles de la herramienta elegida.
import { RotateCcw } from 'lucide-react';
import { findObject } from '../../core/document/tree';
import { neutralEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { currentPage, useEditor } from '../../state/editor/store';
import { resetAllEdits } from '../../state/photo/actions';
import { resolveTarget, usePhoto } from '../../state/photo/store';
import { AdjustSections } from './AdjustSections';
import { CropFields, PerspectiveFields } from './GeometryFields';
import { RetouchFields } from '../retouch/RetouchFields';
import { PhotoUpscaleFields } from '../upscale/PhotoUpscale';
import { MaskFields } from './MaskFields';
import { EraseFields } from '../erase/EraseFields';
import { MatteFields } from '../matte/MatteFields';
import { PhotoExpandFields } from '../expand/PhotoExpand';

export function PhotoPanel() {
  const perspectiveInvalid = usePhoto((state) => state.perspectiveInvalid);
  const target = usePhoto((state) => state.target);
  const tool = usePhoto((state) => state.tool);
  const live = usePhoto((state) => state.live);
  const stored = useEditor((state) => resolveTarget(state.doc, currentPage(state), target)?.edit ?? null);
  const name = useEditor((state) => resolveTarget(state.doc, currentPage(state), target)?.name ?? null);
  const object = useEditor((state) => {
    if (target?.kind !== 'object') return null;
    const found = findObject(currentPage(state)?.objects ?? [], target.id);
    return found ?? null;
  });
  const readOnly = useEditor((state) => state.readOnly);
  const status = usePhoto((state) => state.status);
  const edit = live ?? stored ?? neutralEdit();
  const disabled = readOnly || status !== 'ready';

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex items-start justify-between gap-2 border-b border-tint-strong px-3 pt-3 pb-2">
        <div className="min-w-0">
          <h2 className="panel-heading">{t.photo.title}</h2>
          {name && (
            <p className="truncate text-sm font-semibold" title={name}>
              {name}
            </p>
          )}
        </div>
        <button
          type="button"
          className="panel-link flex-none"
          title={t.photo.resetAllHint}
          disabled={disabled || stored === null}
          onClick={resetAllEdits}
        >
          <RotateCcw size={13} aria-hidden />
          {t.photo.resetAll}
        </button>
      </div>
      {tool === 'adjust' && (
        <AdjustSections edit={edit} disabled={disabled} object={object ? { id: object.id, opacity: object.opacity } : null} />
      )}
      {tool === 'crop' && <CropFields edit={edit} disabled={disabled} />}
      {tool === 'perspective' && <PerspectiveFields edit={edit} disabled={disabled} invalid={perspectiveInvalid} />}
      {tool === 'mask' && <MaskFields edit={edit} disabled={disabled} />}
      {tool === 'erase' && <EraseFields edit={edit} disabled={disabled} />}
      {tool === 'retouch' && <RetouchFields edit={edit} disabled={disabled} />}
      {tool === 'upscale' && <PhotoUpscaleFields disabled={disabled} />}
      {tool === 'background' && <MatteFields edit={edit} disabled={disabled} />}
      {tool === 'expand' && <PhotoExpandFields disabled={disabled} />}
    </div>
  );
}
