// Acciones de «Mis plantillas» (Etapa 8): guardar una página o un diseño, usarla, renombrarla y
// borrarla. Las plantillas incluidas no pasan por aquí.
import type { NavigateFunction } from 'react-router-dom';
import { cloneDocument } from '../../core/document/create';
import type { NoxaraDocument } from '../../core/document/model';
import { fitName } from '../../core/names';
import { t } from '../../i18n/es-MX';
import { mutate } from '../../state/data';
import { askConfirm, askText } from '../../state/dialogs';
import { toastError, toastSuccess } from '../../state/toasts';
import { deleteTemplate, renameTemplate, saveTemplate } from '../../storage/templates';
import type { TemplateRecord } from '../../storage/types';
import { createAndOpen } from '../projects/actions';
import { buildThumbnail } from '../projects/thumbnails';

/** Pide un nombre y guarda una copia del documento (o de una de sus páginas) como plantilla. */
export async function saveAsTemplate(doc: NoxaraDocument, pageId: string | null): Promise<TemplateRecord | null> {
  const page = pageId ? doc.pages.find((item) => item.id === pageId) : null;
  if (pageId && !page) return null;
  const suggested = fitName(page ? `${doc.name} · ${page.name}` : doc.name, doc.name);
  const name = await askText({ title: t.myTemplates.nameTitle, label: t.myTemplates.nameLabel, initial: suggested, confirmLabel: t.common.save });
  if (name === null) return null;
  try {
    const source: NoxaraDocument = page ? { ...doc, pages: [page] } : doc;
    const thumbnail = await buildThumbnail(source).catch(() => '');
    const record = await mutate(() => saveTemplate({ name, doc: source, thumbnail }));
    toastSuccess(t.myTemplates.saved(record.name));
    return record;
  } catch (error) {
    toastError(error);
    return null;
  }
}

/** Proyecto nuevo con el contenido de la plantilla (ids nuevos: la plantilla no cambia). */
export function createFromTemplate(record: TemplateRecord, navigate: NavigateFunction): Promise<void> {
  return createAndOpen(cloneDocument(record.doc, record.name), navigate, t.myTemplates.created);
}

export async function renameTemplateWithPrompt(record: TemplateRecord): Promise<void> {
  const name = await askText({ title: t.myTemplates.renameTitle, label: t.myTemplates.nameLabel, initial: record.name, confirmLabel: t.common.save });
  if (name === null || name === record.name) return;
  try {
    await mutate(() => renameTemplate(record.id, name));
    toastSuccess(t.myTemplates.renamed);
  } catch (error) {
    toastError(error);
  }
}

export async function deleteTemplateWithConfirm(record: TemplateRecord): Promise<void> {
  const accepted = await askConfirm({
    title: t.myTemplates.deleteTitle(record.name),
    body: t.myTemplates.deleteBody,
    confirmLabel: t.myTemplates.delete,
    danger: true,
  });
  if (!accepted) return;
  try {
    await mutate(() => deleteTemplate(record.id));
    toastSuccess(t.myTemplates.deleted);
  } catch (error) {
    toastError(error);
  }
}
