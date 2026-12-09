// Inicio del modo Oficina (versión 1.2.3): crear un Excel, un Word o una presentación, abrir un
// archivo de la computadora y ver los archivos recientes.
import { Download, FileSpreadsheet, FileText, FolderOpen, Presentation, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { findPreset } from '../../core/document/sizes';
import { askConfirm } from '../../state/dialogs';
import { SectionLabel } from '../../ui/Bits';
import { useBusy } from '../../ui/hooks';
import { createFromPreset } from '../projects/presets';
import { downloadOfficeFile, importOfficeFile, newDocument, newSpreadsheet, officePath, refreshOfficeFiles, removeOfficeFile, useOfficeFiles } from './files';

const COPY = {
  start: 'Empezar',
  sheet: 'Hoja de cálculo',
  sheetBody: 'Como Excel: pedidos, ventas, precios.',
  doc: 'Documento',
  docBody: 'Como Word: cartas, tareas, reportes.',
  slides: 'Presentación',
  slidesBody: 'Como PowerPoint: diapositivas.',
  open: 'Abrir archivo',
  openBody: 'Tus .xlsx, .csv, .docx o .pptx.',
  recent: 'Tus archivos de Oficina',
  empty: 'Aquí aparecen tus hojas de cálculo y documentos. Las presentaciones están en «Tus diseños recientes».',
  edited: (date: string) => `Editado ${date}`,
  download: (name: string) => `Descargar ${name}`,
  remove: (name: string) => `Borrar ${name}`,
  confirm: (name: string) => ({ title: `¿Borrar «${name}»?`, body: 'Se borra de Noxara en esta computadora. Si lo necesitas, descárgalo antes.', confirmLabel: 'Borrar', danger: true }),
};

const KIND_ICON = { xlsx: FileSpreadsheet, docx: FileText } as const;

export function OfficeStart() {
  const navigate = useNavigate();
  const [busy, run] = useBusy();
  const input = useRef<HTMLInputElement>(null);
  const files = useOfficeFiles((state) => state.files);
  const status = useOfficeFiles((state) => state.status);
  useEffect(() => {
    void refreshOfficeFiles();
  }, []);

  const slides = findPreset('slides-16-9');
  const cards = [
    { id: 'excel', icon: FileSpreadsheet, title: COPY.sheet, body: COPY.sheetBody, tone: 'office-tone-xlsx', run: () => run(() => newSpreadsheet(navigate)) },
    { id: 'word', icon: FileText, title: COPY.doc, body: COPY.docBody, tone: 'office-tone-docx', run: () => run(() => newDocument(navigate)) },
    { id: 'powerpoint', icon: Presentation, title: COPY.slides, body: COPY.slidesBody, tone: 'office-tone-pptx', run: () => slides && run(() => createFromPreset(slides, navigate)) },
    { id: 'abrir', icon: FolderOpen, title: COPY.open, body: COPY.openBody, tone: '', run: () => input.current?.click() },
  ];

  return (
    <section className="py-8" data-oficina="">
      <SectionLabel>{COPY.start}</SectionLabel>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <li key={card.id}>
              <button type="button" className="office-start-card" disabled={busy} onClick={() => void card.run()} data-nuevo-oficina={card.id}>
                <span className={`office-start-icon ${card.tone}`} aria-hidden>
                  <Icon size={22} strokeWidth={1.75} />
                </span>
                <span className="min-w-0 text-left">
                  <span className="block font-semibold">{card.title}</span>
                  <span className="mt-0.5 block text-xs text-muted">{card.body}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <input
        ref={input}
        type="file"
        hidden
        accept=".xlsx,.xlsm,.csv,.tsv,.docx,.pptx"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void run(() => importOfficeFile(file, navigate));
        }}
        data-abrir-oficina=""
      />
      <div className="mt-10">
        <SectionLabel>{COPY.recent}</SectionLabel>
        {status === 'ready' && files.length === 0 && <p className="mt-3 max-w-xl text-sm text-muted">{COPY.empty}</p>}
        {files.length > 0 && (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {files.map((file) => {
              const Icon = KIND_ICON[file.kind];
              return (
                <li key={file.id} className="flex items-center gap-3 py-2">
                  <span className={`office-start-icon office-start-icon-sm office-tone-${file.kind}`} aria-hidden>
                    <Icon size={16} strokeWidth={1.75} />
                  </span>
                  <Link to={officePath(file)} className="min-w-0 flex-1 hover:underline">
                    <span className="block truncate text-sm font-medium">{file.name}</span>
                    <span className="block text-xs text-muted">{COPY.edited(new Date(file.updatedAt).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }))}</span>
                  </Link>
                  <button type="button" className="office-tool" aria-label={COPY.download(file.name)} onClick={() => downloadOfficeFile(file)}>
                    <Download size={16} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="office-tool"
                    aria-label={COPY.remove(file.name)}
                    onClick={() =>
                      void askConfirm(COPY.confirm(file.name)).then((ok) => {
                        if (ok) void removeOfficeFile(file.id);
                      })
                    }
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
