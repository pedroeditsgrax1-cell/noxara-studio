// PowerPoint (.pptx) en Oficina (versión 1.2.3). Las presentaciones se editan con el editor de
// NOXARA (cada diapositiva es una página) y se guardan como .pptx al exportar.
import type { NavigateFunction } from 'react-router-dom';
import { toastErrorText } from '../../state/toasts';

export async function importPptx(_file: File, _navigate: NavigateFunction): Promise<void> {
  toastErrorText('Abrir presentaciones de PowerPoint llega en la siguiente parte de la 1.2.3.');
}
