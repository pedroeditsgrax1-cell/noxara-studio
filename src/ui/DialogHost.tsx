// Pinta el diálogo pedido a través de state/dialogs.
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { cleanName } from '../core/names';
import { t } from '../i18n/es-MX';
import {
  useDialogs,
  type ChoiceRequest,
  type ConfirmRequest,
  type DialogRequest,
  type LinksRequest,
  type PromptRequest,
} from '../state/dialogs';
import { errorMessage } from '../state/toasts';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { SelectField, TextField } from './Field';

function cancelRequest(request: DialogRequest): void {
  useDialogs.getState().clear();
  if (request.type === 'confirm') request.resolve(false);
  else request.resolve(null);
}

interface ActionsProps {
  request: DialogRequest;
  danger?: boolean;
  focusCancel?: boolean;
}

function Actions({ request, danger, focusCancel }: ActionsProps) {
  return (
    <div className="mt-6 flex flex-wrap justify-end gap-2">
      {/* En confirmaciones el foco empieza en la opción segura. */}
      <Button variant="ghost" data-autofocus={focusCancel ? true : undefined} onClick={() => cancelRequest(request)}>
        {t.common.cancel}
      </Button>
      <Button type="submit" variant={danger ? 'danger' : 'primary'}>
        {request.confirmLabel}
      </Button>
    </div>
  );
}

function ConfirmBody({ request, done }: { request: ConfirmRequest; done: () => void }) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        done();
        request.resolve(true);
      }}
    >
      <p className="text-sm text-muted">{request.body}</p>
      <Actions request={request} danger={request.danger} focusCancel />
    </form>
  );
}

function PromptBody({ request, done }: { request: PromptRequest; done: () => void }) {
  const [value, setValue] = useState(request.initial);
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    try {
      const clean = cleanName(value);
      done();
      request.resolve(clean);
    } catch (problem) {
      setError(errorMessage(problem));
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <TextField
        label={request.label}
        value={value}
        error={error}
        data-autofocus
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
      />
      <Actions request={request} />
    </form>
  );
}

function ChoiceBody({ request, done }: { request: ChoiceRequest; done: () => void }) {
  const [value, setValue] = useState(request.initial);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        done();
        request.resolve(value);
      }}
    >
      <SelectField label={request.label} value={value} data-autofocus onChange={(event) => setValue(event.target.value)}>
        {request.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectField>
      <Actions request={request} />
    </form>
  );
}

function LinksBody({ request }: { request: LinksRequest }) {
  return (
    <>
      <p className="text-sm text-muted">{request.body}</p>
      {request.links.length > 0 && (
        <ul className="mt-3 grid max-h-[40vh] gap-1 overflow-y-auto">
          {request.links.map((link) => (
            <li key={link.to}>
              <Link to={link.to} className="text-sm text-highlight underline" onClick={() => cancelRequest(request)}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex justify-end">
        <Button variant="primary" data-autofocus onClick={() => cancelRequest(request)}>
          {t.common.close}
        </Button>
      </div>
    </>
  );
}

export function DialogHost() {
  const request = useDialogs((state) => state.request);
  const clear = useDialogs((state) => state.clear);
  if (!request) return null;

  return (
    <Dialog key={request.title} title={request.title} onClose={() => cancelRequest(request)}>
      {request.type === 'confirm' && <ConfirmBody request={request} done={clear} />}
      {request.type === 'prompt' && <PromptBody request={request} done={clear} />}
      {request.type === 'choice' && <ChoiceBody request={request} done={clear} />}
      {request.type === 'links' && <LinksBody request={request} />}
    </Dialog>
  );
}
