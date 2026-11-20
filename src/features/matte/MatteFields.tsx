// «Quitar fondo» dentro del modo foto: el resultado es la máscara de la foto (Etapa 4), que se ve
// al momento en la vista y se retoca con el pincel de la máscara.
import { Brush } from 'lucide-react';
import { useEffect } from 'react';
import type { PhotoEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { setPhotoTool } from '../../state/photo/actions';
import { useMatte } from '../../state/matte/store';
import { PanelSection } from '../editor/panels/fields';
import { closeMatte, runPhotoMatte } from './actions';
import { MatteControls } from './MatteControls';

export function MatteFields({ edit, disabled }: { edit: PhotoEdit; disabled: boolean }) {
  const busy = useMatte((state) => state.phase === 'processing');
  // Al cambiar de herramienta o salir del modo foto se para todo y el modelo sale de la memoria.
  useEffect(() => () => closeMatte(), []);
  return (
    <PanelSection title={t.matte.title}>
      <div className="grid gap-2 text-xs" data-matte="panel">
        <p className="text-soft">{t.matte.hint}</p>
        {edit.mask && !busy && <p className="border-l-2 border-highlight pl-2 text-soft">{t.matte.hasMask}</p>}
        <MatteControls disabled={disabled} onRun={() => void runPhotoMatte()} />
        {edit.mask && !busy && (
          <div className="grid gap-1">
            <button type="button" className="panel-action" data-matte="pincel" onClick={() => setPhotoTool('mask')}>
              <Brush size={15} aria-hidden />
              {t.matte.brush}
            </button>
            <p className="text-muted">{t.matte.brushHint}</p>
          </div>
        )}
      </div>
    </PanelSection>
  );
}
