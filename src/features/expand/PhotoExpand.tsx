// «Expandir imagen» dentro del modo foto: la vista ocupa la zona de trabajo y el panel va a la
// derecha. La imagen de partida es la foto del diseño con lo eliminado; si cambia (deshacer,
// aplicar, otra pestaña), se vuelve a leer.
import { useEffect } from 'react';
import { assetIdFromRef } from '../../core/document/model';
import { retouchFormat, retouchOf } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { currentPage, useEditor } from '../../state/editor/store';
import { resolveTarget, usePhoto } from '../../state/photo/store';
import { DoneButton } from '../photo/PhotoToolbar';
import { applyExpandToPhoto, closeExpand, openExpandPhoto } from './actions';
import { ExpandFields } from './ExpandFields';
import { ExpandView } from './ExpandView';

export function PhotoExpandStage() {
  const target = usePhoto((state) => state.target);
  const src = useEditor((state) => resolveTarget(state.doc, currentPage(state), target)?.src ?? null);
  const patchSrc = useEditor((state) => retouchOf(resolveTarget(state.doc, currentPage(state), target)?.edit)?.src ?? null);
  const patchRect = useEditor((state) => retouchOf(resolveTarget(state.doc, currentPage(state), target)?.edit)?.rect ?? null);
  const patchFormat = useEditor((state) => retouchFormat(retouchOf(resolveTarget(state.doc, currentPage(state), target)?.edit)));

  useEffect(() => {
    const assetId = src ? assetIdFromRef(src) : null;
    if (!assetId) return;
    const patchId = patchSrc ? assetIdFromRef(patchSrc) : null;
    void openExpandPhoto(assetId, patchId && patchRect ? { assetId: patchId, rect: patchRect, format: patchFormat } : null);
  }, [src, patchSrc, patchRect, patchFormat]);

  // Al cambiar de herramienta o salir del modo foto se para todo y se suelta la memoria.
  useEffect(() => () => closeExpand(), []);

  return <ExpandView actions={<DoneButton />} />;
}

export function PhotoExpandFields({ disabled }: { disabled: boolean }) {
  return <ExpandFields disabled={disabled} primary={{ label: t.expand.result.apply, hint: t.expand.result.applyHint, note: t.expand.result.applyNote, run: applyExpandToPhoto }} />;
}
