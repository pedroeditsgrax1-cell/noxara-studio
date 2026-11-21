// Ventana del buzón de quejas y sugerencias (mejora, bloque 8): desde Configuración y el menú «⋯».
import { t } from '../../i18n/es-MX';
import { closeFeedback } from '../../state/assistant';
import { Dialog } from '../../ui/Dialog';
import { FeedbackForm } from './FeedbackForm';

export default function FeedbackDialog() {
  return (
    <Dialog title={t.asistente.inboxTitle} onClose={closeFeedback}>
      <FeedbackForm onClose={closeFeedback} />
    </Dialog>
  );
}
