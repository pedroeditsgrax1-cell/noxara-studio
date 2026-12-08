// «Crear mockup» (versión 1.2.2): la página actual puesta en una chapa, carta, sticker, teléfono o
// cartel, en una imagen cuadrada de 1080 px lista para redes. Se descarga o se guarda en la Biblioteca.
import { Download, FolderPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MOCKUP_KINDS, MOCKUP_SURFACES, paintMockup, type MockupKind } from '../../core/mockups/compose';
import { mutate } from '../../state/data';
import { currentPage, useEditor } from '../../state/editor/store';
import { toastError, toastSuccess } from '../../state/toasts';
import { addAssets, getAsset } from '../../storage/assets';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { downloadBlob } from '../../ui/download';
import { prepareAsset } from '../library/prepare';
import { useMockup } from './state';

const SIZE = 1080;
/** Lado mayor con que se dibuja la página para el mockup: nítida sin tardar mucho. */
const SOURCE_SIDE = 1600;

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

export default function MockupDialog() {
  const close = () => useMockup.setState({ open: false });
  const doc = useEditor((state) => state.doc);
  const page = useEditor((state) => currentPage(state));
  const [kind, setKind] = useState<MockupKind>('card');
  const [surface, setSurface] = useState<string>(MOCKUP_SURFACES[0]);
  const [source, setSource] = useState<ImageBitmap | null>(null);
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!doc || !page) return;
    let alive = true;
    void (async () => {
      try {
        const { renderPageBlob } = await import('../../editor-engine');
        const scale = SOURCE_SIDE / Math.max(doc.width, doc.height);
        const blob = await renderPageBlob(doc, page, loadAsset, { scale, type: 'image/png' });
        const bitmap = await createImageBitmap(blob);
        if (alive) setSource(bitmap);
        else bitmap.close();
      } catch (error) {
        if (alive) setFailed(true);
        toastError(error);
      }
    })();
    return () => {
      alive = false;
    };
  }, [doc, page]);

  useEffect(() => () => source?.close(), [source]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx || !source) return;
    ctx.clearRect(0, 0, SIZE, SIZE);
    paintMockup(ctx, { image: source, width: source.width, height: source.height }, { kind, surface, size: SIZE });
  }, [source, kind, surface]);

  const blob = () => new Promise<Blob | null>((resolve) => canvas.current?.toBlob(resolve, 'image/png') ?? resolve(null));
  const fileName = () => `${doc?.name ?? 'diseño'} - mockup ${MOCKUP_KINDS.find((entry) => entry.kind === kind)?.name ?? ''}.png`;

  const download = async () => {
    const file = await blob();
    if (file) downloadBlob(file, fileName());
  };

  const save = async () => {
    const file = await blob();
    if (!file) return;
    try {
      const asset = await prepareAsset(new File([file], fileName(), { type: 'image/png' }));
      await mutate(() => addAssets([asset]));
      toastSuccess('Mockup guardado en tu Biblioteca.');
    } catch (error) {
      toastError(error);
    }
  };

  return (
    <Dialog
      title="Crear mockup para redes"
      onClose={close}
      wide
      footer={
        <>
          <Button onClick={close}>Cerrar</Button>
          <Button disabled={!source} onClick={() => void save()}>
            <FolderPlus size={15} aria-hidden />
            Guardar en la Biblioteca
          </Button>
          <Button variant="primary" disabled={!source} onClick={() => void download()}>
            <Download size={15} aria-hidden />
            Descargar PNG
          </Button>
        </>
      }
    >
      <div className="grid gap-4 text-sm md:grid-cols-[14rem_1fr]">
        <div className="grid content-start gap-3">
          <p className="text-muted">Tu página puesta en un objeto real, con luz y sombra. Sale cuadrada (1080 × 1080), ideal para publicar.</p>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Objeto">
            {MOCKUP_KINDS.map((entry) => (
              <button key={entry.kind} type="button" className="chip" aria-pressed={kind === entry.kind} onClick={() => setKind(entry.kind)}>
                {entry.name}
              </button>
            ))}
          </div>
          <p className="text-xs font-semibold">Superficie</p>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Superficie">
            {MOCKUP_SURFACES.map((color) => (
              <button
                key={color}
                type="button"
                className="palette-swatch"
                style={{ background: color }}
                aria-label={`Superficie ${color}`}
                aria-pressed={surface === color}
                onClick={() => setSurface(color)}
              />
            ))}
          </div>
        </div>
        <div className="grid place-items-center border border-line bg-raised p-2">
          {failed ? (
            <p className="p-4 text-soft">No se pudo dibujar la página.</p>
          ) : (
            <canvas ref={canvas} width={SIZE} height={SIZE} className="aspect-square w-full max-w-md" aria-label="Vista previa del mockup" role="img" />
          )}
          {!source && !failed && <p className="text-xs text-muted">Preparando…</p>}
        </div>
      </div>
    </Dialog>
  );
}
