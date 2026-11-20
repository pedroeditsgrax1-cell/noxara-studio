// Aplicar el resultado a la foto del diseño: imagen nueva en la biblioteca y, en un solo paso de
// historial, la foto pasa a usarla. Se conserva la caja y, cuando tiene sentido, la edición.
import { assetIdFromRef, assetRef } from '../../core/document/model';
import { retouchOf } from '../../core/photo/types';
import { findObject } from '../../core/document/tree';
import { boxAfterCrop, carryEdit } from '../../core/upscale/carry';
import { t } from '../../i18n/es-MX';
import { patchObject, setBackground } from '../../state/editor/actions';
import { currentPage, useEditor } from '../../state/editor/store';
import { currentTarget } from '../../state/photo/actions';
import { usePhoto } from '../../state/photo/store';
import { toastError, toastErrorText } from '../../state/toasts';
import { useUpscale } from '../../state/upscale/store';
import { saveToLibrary } from './apply-library';

export async function applyToPhoto(): Promise<void> {
  const { result, source } = useUpscale.getState();
  const target = usePhoto.getState().target;
  const resolved = currentTarget();
  if (!result || !source || source.origin.kind !== 'photo' || !target || !resolved) return;
  // Si la foto cambió mientras se revisaba (deshacer, otra pestaña), el resultado ya no corresponde.
  const patchNow = retouchOf(resolved.edit);
  const samePhoto = assetIdFromRef(resolved.src) === source.origin.assetId && (patchNow ? assetIdFromRef(patchNow.src) : null) === (source.origin.patch?.assetId ?? null);
  if (!samePhoto) {
    toastErrorText(t.upscale.source.gone);
    return;
  }
  let assetId: string;
  try {
    assetId = (await saveToLibrary(source, result)).id;
  } catch (error) {
    toastError(error);
    return;
  }
  const src = assetRef(assetId);
  const edit = carryEdit(resolved.edit, result.plan);
  if (target.kind === 'background') {
    const page = useEditor.getState().doc?.pages.find((item) => item.id === target.pageId);
    if (page?.background.type === 'image') setBackground({ ...page.background, src, edit });
  } else {
    // Con recorte, una imagen suelta ajusta su caja a la zona recortada (misma escala y sitio).
    // Un marco conserva su forma y su tamaño: la foto nueva lo llena según su ajuste.
    const page = currentPage(useEditor.getState());
    const object = page ? findObject(page.objects, target.id) : undefined;
    const box =
      result.plan.crop && object?.type === 'image'
        ? boxAfterCrop(object, { width: source.width, height: source.height }, resolved.edit ?? null, edit, result.plan.crop, { width: result.width, height: result.height })
        : {};
    // Un solo paso de historial: foto, edición y caja a la vez.
    patchObject(target.id, { src, edit, ...box });
  }
  useUpscale.setState({ result: null, notice: t.upscale.result.applied });
}
