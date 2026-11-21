// Configuración → Ayuda y sugerencias (mejora, bloque 8): abrir el asistente y el buzón, y decidir
// si el asistente marca sugerencias según la pantalla.
import { LifeBuoy, Mailbox } from 'lucide-react';
import { t } from '../../i18n/es-MX';
import { openAssistant, openFeedback, resetTips, setTipsEnabled, useAssistant } from '../../state/assistant';
import { toastSuccess } from '../../state/toasts';
import { SectionLabel } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { Toggle } from '../../ui/Field';
import { FeedbackFallbackLink } from '../feedback/FallbackLink';

const copy = t.asistente;

export function HelpSection() {
  const tips = useAssistant((state) => state.tips);
  const pending = useAssistant((state) => state.pending);
  return (
    <section className="flex flex-col gap-4" data-ayuda-configuracion="">
      <SectionLabel>{copy.settingsTitle}</SectionLabel>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => openAssistant()} data-abrir-asistente="">
          <LifeBuoy size={15} aria-hidden />
          {copy.settingsOpenAssistant}
        </Button>
        <Button onClick={openFeedback} data-abrir-buzon="">
          <Mailbox size={15} aria-hidden />
          {copy.inboxTitle}
        </Button>
      </div>
      {pending > 0 && <p className="text-xs text-soft">{copy.pending(pending)}</p>}
      <FeedbackFallbackLink className="inline-flex items-center gap-1.5 self-start text-xs text-muted underline-offset-2 hover:text-content hover:underline" />
      <Toggle label={copy.settingsTips} hint={copy.settingsTipsHint} checked={tips.enabled} onChange={(checked) => void setTipsEnabled(checked)} />
      <div>
        <Button
          variant="ghost"
          className="px-0!"
          disabled={tips.dismissed.length === 0}
          title={tips.dismissed.length === 0 ? copy.settingsNoDismissed : undefined}
          onClick={() => {
            void resetTips();
            toastSuccess(copy.settingsTipsReset);
          }}
          data-recuperar-sugerencias=""
        >
          {copy.settingsResetTips}
        </Button>
      </div>
    </section>
  );
}
