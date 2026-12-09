// Diálogo «Crear en lote» (versión 1.2.2): la página actual como plantilla + una lista pegada de
// Excel, Google Sheets o un CSV → una página nueva por renglón. Se deshace con Ctrl+Z.
import { useEffect, useMemo, useRef, useState } from 'react';
import { imageIndex, mergeRows, missingFields, pageFields, parseTable, MAX_ROWS } from '../../core/bulk/merge';
import { insertPagesAfter } from '../../core/document/pages';
import { applyDocument } from '../../state/editor/session';
import { currentPage, useEditor } from '../../state/editor/store';
import { toastErrorText, toastSuccess } from '../../state/toasts';
import { listLibraryAssets } from '../../storage/assets';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SelectField } from '../../ui/Field';
import { useBulk } from './state';

const COPY = {
  title: 'Crear en lote',
  how1: 'La página que tienes abierta es la plantilla. En sus textos escribe el nombre de una columna entre llaves dobles, por ejemplo {{nombre}} o {{precio}}.',
  how2: 'Para cambiar la foto en cada página, ponle a la capa de la imagen o del marco el nombre {{imagen}} y en la lista escribe el nombre de la imagen tal como está en tu Biblioteca.',
  fieldsNone: 'Esta página todavía no tiene campos {{…}}. Escríbelos en los textos y vuelve a abrir esta ventana.',
  fields: 'Campos de la plantilla:',
  paste: 'Pega aquí tu lista (el primer renglón son los nombres de las columnas)',
  placeholder: 'nombre\ttipo\tprecio\timagen\nDragón\tFuego\t25\tdragon\nRayo\tEléctrico\t30\trayo',
  file: 'Abrir archivo CSV',
  found: (rows: number, columns: number) => `${rows} ${rows === 1 ? 'renglón' : 'renglones'} y ${columns} ${columns === 1 ? 'columna' : 'columnas'}.`,
  missing: (names: string[]) => `Sin columna para: ${names.join(', ')}. Esos campos se quedan como están.`,
  tooMany: `Se usan los primeros ${MAX_ROWS} renglones.`,
  nameColumn: 'Nombre de cada página',
  nameAuto: 'Número de renglón',
  make: (rows: number) => `Crear ${rows} ${rows === 1 ? 'página' : 'páginas'}`,
  cancel: 'Cancelar',
  done: (rows: number) => `Listo: ${rows} ${rows === 1 ? 'página nueva' : 'páginas nuevas'}. Ctrl+Z lo deshace.`,
  missingImages: (names: string[]) => `No encontré en la Biblioteca: ${names.slice(0, 5).join(', ')}${names.length > 5 ? '…' : ''}. Esas páginas conservan la foto de la plantilla.`,
};

export default function BulkDialog() {
  const close = () => useBulk.setState({ open: false });
  const page = useEditor((state) => currentPage(state));
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [nameColumn, setNameColumn] = useState('');
  const [images, setImages] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void listLibraryAssets().then((assets) => setImages(assets.filter((asset) => asset.type.startsWith('image/')).map(({ id, name }) => ({ id, name }))));
  }, []);

  const fields = useMemo(() => (page ? pageFields(page) : []), [page]);
  const table = useMemo(() => parseTable(text), [text]);
  const rows = table.rows.length;
  const missing = page && rows > 0 ? missingFields(page, table) : [];
  const pasted = text.trim() !== '';

  const make = () => {
    const state = useEditor.getState();
    if (!page || !state.doc || rows === 0) return;
    setBusy(true);
    const result = mergeRows(page, table, imageIndex(images), nameColumn || undefined);
    applyDocument(insertPagesAfter(state.doc, page.id, result.pages), { key: null, pageId: result.pages[0]?.id ?? page.id });
    toastSuccess(COPY.done(result.pages.length));
    if (result.missingImages.length > 0) toastErrorText(COPY.missingImages(result.missingImages));
    close();
  };

  const loadFile = async (file: File) => setText(await file.text());

  return (
    <Dialog
      title={COPY.title}
      onClose={close}
      wide
      footer={
        <>
          <Button onClick={close}>{COPY.cancel}</Button>
          <Button variant="primary" disabled={busy || rows === 0 || fields.length === 0} onClick={make}>
            {COPY.make(rows)}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        <p>{COPY.how1}</p>
        <p className="text-muted">{COPY.how2}</p>
        {fields.length === 0 ? (
          <p className="border border-line p-3">{COPY.fieldsNone}</p>
        ) : (
          <p>
            {COPY.fields}{' '}
            {fields.map((field) => (
              <code key={field} className="mr-1 border border-line px-1">{`{{${field}}}`}</code>
            ))}
          </p>
        )}
        <label className="mt-2 text-xs font-medium text-muted" htmlFor="lista-lote">
          {COPY.paste}
        </label>
        <textarea
          id="lista-lote"
          className="min-h-40 w-full border border-control bg-ground p-2 font-mono text-xs"
          placeholder={COPY.placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
          spellCheck={false}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => fileRef.current?.click()}>{COPY.file}</Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void loadFile(file);
            }}
          />
          {pasted && <span role="status">{COPY.found(rows, table.headers.length)}</span>}
        </div>
        {missing.length > 0 && <p className="text-soft">{COPY.missing(missing)}</p>}
        {rows >= MAX_ROWS && <p className="text-soft">{COPY.tooMany}</p>}
        {table.headers.length > 0 && (
          <SelectField label={COPY.nameColumn} value={nameColumn} onChange={(event) => setNameColumn(event.target.value)} className="max-w-xs">
            <option value="">{COPY.nameAuto}</option>
            {table.headers.map((header) => (
              <option key={header} value={header}>
                {header}
              </option>
            ))}
          </SelectField>
        )}
      </div>
    </Dialog>
  );
}
