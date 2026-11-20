// Abre un archivo .noxara: lo valida, lo guarda como proyecto nuevo y lo muestra.
import { FolderInput } from 'lucide-react';
import { useRef, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { NOXARA_EXTENSION } from '../../project-format/format';
import { importProjectFile } from '../../project-format/import';
import { mutate } from '../../state/data';
import { toastError, toastSuccess } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { useBusy } from '../../ui/hooks';

export function OpenProjectButton({ className }: { className?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [busy, run] = useBusy();

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Se limpia para poder elegir otra vez el mismo archivo.
    event.target.value = '';
    if (!file) return;
    await run(async () => {
      try {
        const meta = await mutate(() => importProjectFile(file));
        toastSuccess(t.projects.imported(meta.name));
        navigate(paths.project(meta.id));
      } catch (error) {
        toastError(error);
      }
    });
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={NOXARA_EXTENSION}
        hidden
        aria-hidden
        tabIndex={-1}
        onChange={(event) => void onFile(event)}
      />
      <Button
        variant="outline"
        title={t.top.openHint}
        className={className}
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        <FolderInput size={16} aria-hidden />
        {busy ? t.top.opening : t.top.openProject}
      </Button>
    </>
  );
}
