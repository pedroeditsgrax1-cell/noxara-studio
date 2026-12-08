// Abrir un .noxara con doble clic (versión 1.2.2). La app de escritorio guarda el archivo que
// Windows le pasó y avisa; aquí se importa como proyecto y se abre. En la web no hace nada.
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { importProjectBytes } from '../../project-format/import';
import { mutate, useData } from '../../state/data';
import { toastError, toastSuccess } from '../../state/toasts';

export function OpenFromDesktop() {
  const navigate = useNavigate();
  const ready = useData((state) => state.status === 'ready');

  useEffect(() => {
    const bridge = window.noxaraEscritorio;
    if (!ready || typeof bridge?.tomarArchivoAbierto !== 'function') return;
    let busy = false;
    const take = async () => {
      if (busy) return;
      busy = true;
      try {
        for (;;) {
          const file = await bridge.tomarArchivoAbierto!();
          if (!file) break;
          try {
            const meta = await mutate(() => importProjectBytes(file.bytes));
            toastSuccess(t.projects.imported(meta.name));
            navigate(paths.project(meta.id));
          } catch (error) {
            toastError(error);
          }
        }
      } finally {
        busy = false;
      }
    };
    void take();
    return bridge.alAbrirArchivo?.(() => void take());
  }, [ready, navigate]);

  return null;
}
