// Confirmación de derechos (ficha 4.6): la primera vez que se eliminan objetos en un proyecto,
// la persona confirma que la foto es suya o tiene autorización. Se recuerda por proyecto.
import { t } from '../../i18n/es-MX';
import { askConfirm } from '../../state/dialogs';
import { useEditor } from '../../state/editor/store';
import { toastErrorText } from '../../state/toasts';
import { confirmRetouchRights, hasRetouchRights } from '../../storage/settings';

export async function ensureRetouchRights(): Promise<boolean> {
  const projectId = useEditor.getState().projectId;
  if (!projectId) return false;
  if (await hasRetouchRights(projectId).catch(() => false)) return true;
  const accepted = await askConfirm({ title: t.retouch.rightsTitle, body: t.retouch.rightsBody, confirmLabel: t.retouch.rightsConfirm });
  if (!accepted) {
    toastErrorText(t.retouch.rightsDeclined);
    return false;
  }
  await confirmRetouchRights(projectId).catch(() => undefined);
  return true;
}
