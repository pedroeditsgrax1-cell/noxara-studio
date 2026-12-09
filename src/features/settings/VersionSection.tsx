// Versión 1.2.5: qué versión tienes, buscar actualizaciones a mano, las novedades de tu versión y
// la lista de todos los cambios (GitHub Releases).
import { ExternalLink, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { APP_VERSION } from '../../core/app-info';
import { parseNotes, type NoteBlock } from '../../core/release-notes';
import { toastErrorText, toastSuccess } from '../../state/toasts';
import { SectionLabel } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { NotesView } from '../update/NotesView';
import { RELEASES_PAGE, fetchReleaseNotes, lookForUpdate } from '../update/state';

export function VersionSection() {
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<NoteBlock[] | null | 'error'>(null);
  const check = async () => {
    setBusy(true);
    try {
      const result = await lookForUpdate();
      if (result === 'al-dia') toastSuccess(`Ya tienes la versión más nueva (${APP_VERSION}).`);
      if (result === 'error') toastErrorText('No se pudo revisar. Revisa tu internet e inténtalo otra vez.');
    } finally {
      setBusy(false);
    }
  };
  const showNotes = async () => {
    const result = await fetchReleaseNotes(APP_VERSION);
    setNotes(result ? parseNotes(result.body) : 'error');
  };
  return (
    <section data-version-actual="">
      <SectionLabel>Versión y actualizaciones</SectionLabel>
      <p className="mt-3 text-sm">
        Tienes la versión <strong>{APP_VERSION}</strong>. Noxara se actualiza sola: cuando sale una nueva, te pregunta si quieres actualizar.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => void check()} disabled={busy}>
          <RefreshCw size={15} aria-hidden className={busy ? 'animate-spin' : undefined} />
          Buscar actualizaciones
        </Button>
        <Button variant="ghost" onClick={() => void showNotes()}>
          Novedades de mi versión
        </Button>
        <a className="inline-flex min-h-10 items-center gap-2 px-3 text-sm text-muted hover:text-content" href={RELEASES_PAGE} target="_blank" rel="noreferrer">
          <ExternalLink size={15} aria-hidden />
          Todos los cambios
        </a>
      </div>
      {notes === 'error' && <p className="mt-3 text-sm text-muted">No se pudieron cargar las novedades (revisa tu internet).</p>}
      {Array.isArray(notes) && (
        <div className="mt-3 border border-line p-3">
          {notes.length > 0 ? <NotesView blocks={notes} /> : <p className="text-sm text-muted">Esta versión no tiene notas.</p>}
        </div>
      )}
    </section>
  );
}
