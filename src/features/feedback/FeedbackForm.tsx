// Formulario del buzón de quejas y sugerencias (mejora, bloque 8). Se usa dentro del asistente y en
// su propia ventana (Configuración y menú «⋯»). Muestra todo lo que se enviará antes de enviarlo.
import { Send } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { FEEDBACK_KINDS, MESSAGE_MAX, type FeedbackKind } from '../../core/feedback';
import { cooldownSeconds, currentDeviceLine, submitFeedback, type SendOutcome } from '../../feedback/send';
import { t } from '../../i18n/es-MX';
import { useAssistant } from '../../state/assistant';
import { Button } from '../../ui/Button';
import { SelectField, TextField } from '../../ui/Field';
import { FeedbackFallbackLink } from './FallbackLink';

const copy = t.asistente;

type Status = { kind: 'idle' } | { kind: 'sending' } | Exclude<SendOutcome, { kind: 'problem' }>;

export function FeedbackForm({ onClose, autoFocus = true }: { onClose?: () => void; autoFocus?: boolean }) {
  const [kind, setKind] = useState<FeedbackKind>('sugerencia');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [problem, setProblem] = useState<string | null>(null);
  const [problemField, setProblemField] = useState<'message' | 'email' | null>(null);
  const [wait, setWait] = useState(() => cooldownSeconds());
  const pending = useAssistant((state) => state.pending);
  const device = useMemo(() => currentDeviceLine(), []);
  const messageId = useId();
  const noteId = `${messageId}-nota`;

  // Cuenta atrás de la pausa entre envíos.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait(cooldownSeconds()), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const send = async () => {
    setProblem(null);
    setProblemField(null);
    setStatus({ kind: 'sending' });
    const outcome = await submitFeedback({ kind, message, email });
    if (outcome.kind === 'problem') {
      setStatus({ kind: 'idle' });
      setProblem(outcome.problem === 'cooldown' ? copy.cooldownWait(Math.max(1, cooldownSeconds())) : copy.problems[outcome.problem]);
      setProblemField(outcome.problem.startsWith('message') ? 'message' : outcome.problem.startsWith('email') ? 'email' : null);
      setWait(cooldownSeconds());
      return;
    }
    setStatus(outcome);
    setWait(cooldownSeconds());
    setMessage('');
  };

  if (status.kind === 'sent' || status.kind === 'queued') {
    const sent = status.kind === 'sent';
    return (
      <div className="grid gap-3" data-buzon-resultado={status.kind}>
        <div role="status" className="border-l-2 border-accent py-1 pl-4">
          <p className="font-semibold">{sent ? copy.sent : status.reason === 'offline' ? copy.queued : copy.queuedFailed}</p>
          <p className="mt-1 text-sm text-muted">{sent ? copy.sentBody : copy.queuedBody}</p>
        </div>
        {!sent && <FeedbackFallbackLink />}
        <div className="flex flex-wrap justify-end gap-2">
          {onClose && (
            <Button variant="ghost" onClick={onClose}>
              {t.common.close}
            </Button>
          )}
          <Button variant="primary" data-autofocus onClick={() => setStatus({ kind: 'idle' })}>
            {copy.another}
          </Button>
        </div>
      </div>
    );
  }

  const sending = status.kind === 'sending';
  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!sending) void send();
      }}
      data-buzon=""
    >
      <p className="text-sm text-muted">{copy.inboxLead}</p>
      <SelectField label={copy.kind} value={kind} onChange={(event) => setKind(event.target.value as FeedbackKind)} data-buzon-tipo="">
        {FEEDBACK_KINDS.map((value) => (
          <option key={value} value={value}>
            {copy.kinds[value]}
          </option>
        ))}
      </SelectField>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <label htmlFor={messageId} className="text-xs font-medium text-muted">
            {copy.message}
          </label>
          <span id={noteId} className="text-xs text-muted tabular-nums" aria-live="off">
            {copy.messageCount(message.length, MESSAGE_MAX)}
          </span>
        </div>
        <textarea
          id={messageId}
          value={message}
          maxLength={MESSAGE_MAX}
          rows={5}
          required
          aria-invalid={problemField === 'message' || undefined}
          aria-describedby={noteId}
          placeholder={copy.messagePlaceholder}
          className="feedback-text"
          onChange={(event) => setMessage(event.target.value)}
          data-autofocus={autoFocus || undefined}
          data-buzon-mensaje=""
        />
      </div>
      <TextField
        label={copy.email}
        hint={copy.emailHint}
        type="email"
        inputMode="email"
        autoComplete="email"
        maxLength={254}
        value={email}
        error={problemField === 'email' ? problem : null}
        onChange={(event) => setEmail(event.target.value)}
        data-buzon-correo=""
      />
      <div className="border border-line bg-raised p-3">
        <p className="text-xs font-medium text-muted">{copy.deviceTitle}</p>
        <p className="mt-1 text-sm break-words" data-buzon-dispositivo="">
          {device}
        </p>
        <p className="mt-1.5 text-xs text-muted">{copy.deviceHint}</p>
      </div>
      <p className="text-xs text-muted">{copy.privacy}</p>
      {pending > 0 && (
        <p className="text-xs text-soft" data-buzon-pendientes={pending}>
          {copy.pending(pending)}
        </p>
      )}
      {problem && problemField !== 'email' && (
        <p role="alert" className="text-sm text-soft" data-buzon-problema="">
          {problem}
        </p>
      )}
      {wait > 0 && !problem && (
        <p className="text-xs text-muted" aria-live="polite">
          {copy.cooldownWait(wait)}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FeedbackFallbackLink />
        <Button type="submit" variant="primary" disabled={sending || wait > 0} data-buzon-enviar="">
          <Send size={15} aria-hidden />
          {sending ? copy.sending : copy.send}
        </Button>
      </div>
      <p className="text-xs text-muted">{copy.fallbackHint}</p>
    </form>
  );
}
