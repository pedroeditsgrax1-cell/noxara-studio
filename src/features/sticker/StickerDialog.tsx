// Diálogo «Contorno de sticker» (versión 1.2.2). Los textos viven aquí y no en i18n para que la
// función se agregue sin tocar archivos grandes.
import { useState } from 'react';
import type { ImageObject } from '../../core/document/model';
import { walkObjects } from '../../core/document/model';
import { patchObject } from '../../state/editor/actions';
import { currentPage, useEditor } from '../../state/editor/store';
import { toastError, toastSuccess } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SelectField, Toggle } from '../../ui/Field';
import { applySticker, STICKER_DEFAULTS, type StickerBorder } from './outline';
import { useSticker } from './state';

const COPY = {
  title: 'Contorno de sticker',
  lead: 'Agrega un borde blanco alrededor de la figura, como los stickers troquelados. Funciona mejor con imágenes sin fondo (usa antes «Quitar fondo»).',
  border: 'Grosor del borde',
  borders: { fino: 'Fino', medio: 'Medio', grueso: 'Grueso' } satisfies Record<StickerBorder, string>,
  cutLine: 'Línea de corte',
  cutLineHint: 'Una línea fina por fuera del borde para saber por dónde cortar.',
  apply: 'Poner contorno',
  working: 'Creando el sticker…',
  cancel: 'Cancelar',
  done: 'Listo: el sticker quedó en tu Biblioteca. Ctrl+Z regresa la imagen original.',
};

function findImage(id: string): ImageObject | null {
  const page = currentPage(useEditor.getState());
  let found: ImageObject | null = null;
  if (page) walkObjects(page.objects, (object) => {
    if (object.id === id && object.type === 'image') found = object;
  });
  return found;
}

export default function StickerDialog({ objectId }: { objectId: string }) {
  const close = () => useSticker.setState({ objectId: null });
  const [border, setBorder] = useState<StickerBorder>(STICKER_DEFAULTS.border);
  const [cutLine, setCutLine] = useState(STICKER_DEFAULTS.cutLine);
  const [busy, setBusy] = useState(false);

  const apply = async () => {
    const doc = useEditor.getState().doc;
    const object = findImage(objectId);
    if (!doc || !object) return close();
    setBusy(true);
    try {
      const patch = await applySticker(doc, object, { ...STICKER_DEFAULTS, border, cutLine });
      patchObject(object.id, patch);
      toastSuccess(COPY.done);
      close();
    } catch (error) {
      toastError(error);
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={COPY.title}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>{COPY.cancel}</Button>
          <Button variant="primary" disabled={busy} onClick={() => void apply()}>
            {busy ? COPY.working : COPY.apply}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <p className="text-muted">{COPY.lead}</p>
        <SelectField label={COPY.border} value={border} onChange={(event) => setBorder(event.target.value as StickerBorder)} className="max-w-xs">
          {(Object.keys(COPY.borders) as StickerBorder[]).map((value) => (
            <option key={value} value={value}>
              {COPY.borders[value]}
            </option>
          ))}
        </SelectField>
        <Toggle label={COPY.cutLine} hint={COPY.cutLineHint} checked={cutLine} onChange={setCutLine} />
      </div>
    </Dialog>
  );
}
