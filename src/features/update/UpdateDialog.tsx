// Versión 1.2.5: «Hay una nueva actualización. ¿Deseas actualizar?» con Sí, No y «Ver qué hay de
// nuevo». En la PC y en el celular; en el celular ocupa casi toda la pantalla, en la PC es mediana.
import { ExternalLink, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { parseNotes, type NoteBlock } from '../../core/release-notes';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { NotesView } from './NotesView';
import { acceptUpdate, declineUpdate, fetchReleaseNotes, releasePage, useUpdate, watchUpdates, type UpdateOffer } from './state';

export function UpdateDialog() {
  const { offer, open, applying } = useUpdate();
  const [notes, setNotes] = useState<{ version: string | null; blocks: NoteBlock[] } | null>(null);
  useEffect(() => watchUpdates(), []);
  useEffect(() => {
    if (!open || !offer) return;
    let alive = true;
    void fetchReleaseNotes(offer.version).then((result) => {
      if (alive) setNotes(result ? { version: result.version || offer.version, blocks: parseNotes(result.body) } : { version: offer.version, blocks: [] });
    });
    return () => {
      alive = false;
    };
  }, [open, offer]);

  if (!open || !offer) return null;
  return <UpdateDialogView offer={offer} applying={applying} notes={notes} onYes={() => void acceptUpdate()} onNo={declineUpdate} />;
}

interface ViewProps {
  offer: UpdateOffer;
  applying: boolean;
  notes: { version: string | null; blocks: NoteBlock[] } | null;
  onYes: () => void;
  onNo: () => void;
}

/** La ventana en sí (separada para poder probarla). */
export function UpdateDialogView({ offer, applying, notes, onYes, onNo }: ViewProps) {
  const version = offer.version ?? notes?.version ?? null;
  return (
    <Dialog
      title="Hay una nueva actualización"
      onClose={onNo}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2" data-ventana-actualizar="">
          <a className="inline-flex min-h-10 items-center gap-2 px-2 text-sm text-muted hover:text-content" href={releasePage(version)} target="_blank" rel="noreferrer">
            <ExternalLink size={15} aria-hidden />
            Ver qué hay de nuevo
          </a>
          <span className="flex-1" />
          <Button variant="ghost" disabled={applying} onClick={onNo}>
            No, ahora no
          </Button>
          <Button variant="primary" disabled={applying} onClick={onYes} data-autofocus>
            <RefreshCw size={15} aria-hidden className={applying ? 'animate-spin' : undefined} />
            {applying ? 'Actualizando…' : 'Sí, actualizar'}
          </Button>
        </div>
      }
    >
      <p className="text-base">
        {version ? (
          <>
            Ya salió la versión <strong>{version}</strong> de NOXARA STUDIO. ¿Deseas actualizar?
          </>
        ) : (
          <>Hay mejoras nuevas en NOXARA STUDIO. ¿Deseas actualizar?</>
        )}
      </p>
      <p className="mt-1 text-sm text-muted">
        {offer.kind === 'desktop'
          ? 'Si dices que sí, el programa se cierra, se actualiza y se vuelve a abrir solo. Tus proyectos no se tocan.'
          : 'Si dices que sí, Noxara se recarga con la versión nueva. Tus proyectos no se tocan.'}{' '}
        Si dices que no, sigues igual y te volvemos a preguntar la próxima vez que abras Noxara.
      </p>
      {applying && offer.kind === 'desktop' && <p className="mt-2 text-sm">Descargando… cuando termine, Noxara se reinicia sola.</p>}
      {notes && notes.blocks.length > 0 && (
        <div className="mt-4 max-h-[40vh] overflow-y-auto border-t border-line pt-3">
          <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Novedades</p>
          <NotesView blocks={notes.blocks} />
        </div>
      )}
    </Dialog>
  );
}
