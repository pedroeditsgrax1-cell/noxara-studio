// «Mejorar y ampliar» dentro del modo foto: la vista ocupa la zona de trabajo y el panel va a la
// derecha. La imagen de partida es la foto del diseño con lo eliminado; si cambia (deshacer,
// aplicar, otra pestaña), se vuelve a leer.
import { useEffect } from 'react';
import { assetIdFromRef } from '../../core/document/model';
import { retouchFormat, retouchOf } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { currentPage, useEditor } from '../../state/editor/store';
import { resolveTarget, usePhoto } from '../../state/photo/store';
import { useUpscale } from '../../state/upscale/store';
import { DoneButton } from '../photo/PhotoToolbar';
import { closeUpscale, openPhotoSource } from './actions';
import { applyToPhoto } from './apply-photo';
import { UpscaleFields } from './UpscaleFields';
import { UpscaleView } from './UpscaleView';

export function PhotoUpscaleStage() {
  const target = usePhoto((state) => state.target);
  const src = useEditor((state) => resolveTarget(state.doc, currentPage(state), target)?.src ?? null);
  const patchSrc = useEditor((state) => retouchOf(resolveTarget(state.doc, currentPage(state), target)?.edit)?.src ?? null);
  const patchRect = useEditor((state) => retouchOf(resolveTarget(state.doc, currentPage(state), target)?.edit)?.rect ?? null);
  const patchFormat = useEditor((state) => retouchFormat(retouchOf(resolveTarget(state.doc, currentPage(state), target)?.edit)));

  useEffect(() => {
    const assetId = src ? assetIdFromRef(src) : null;
    if (!assetId) return;
    const patchId = patchSrc ? assetIdFromRef(patchSrc) : null;
    void openPhotoSource(assetId, patchId && patchRect ? { assetId: patchId, rect: patchRect, format: patchFormat } : null);
  }, [src, patchSrc, patchRect, patchFormat]);

  // Al cambiar de herramienta o salir del modo foto se para todo y se suelta la memoria.
  useEffect(() => () => closeUpscale(), []);

  return <UpscaleView actions={<DoneButton />} />;
}

export function PhotoUpscaleFields({ disabled }: { disabled: boolean }) {
  const hasPatch = useUpscale((state) => state.source?.origin.kind === 'photo' && state.source.origin.patch !== null);
  return (
    <UpscaleFields
      disabled={disabled}
      onApply={applyToPhoto}
      applyHint={t.upscale.result.applyHintPhoto}
      applyNote={(moved, cropped) => `${cropped ? t.upscale.result.keepsCropped : moved ? t.upscale.result.keepsMoved : t.upscale.result.keepsAll}${hasPatch ? ` ${t.upscale.result.keepsPatch}` : ''}`}
    />
  );
}
