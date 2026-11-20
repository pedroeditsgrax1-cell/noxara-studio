// Añadir páginas desde una plantilla propia o incluida (Etapa 8). Las páginas se copian con ids
// nuevos y se adaptan al tamaño del diseño abierto; la plantilla no cambia.
import type { NoxaraDocument } from '../../core/document/model';
import { renderThumbnail } from '../../core/preview/svg';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { insertPagesFrom } from '../../state/editor/pages';
import { useEditor } from '../../state/editor/store';
import { SectionLabel, Thumb } from '../../ui/Bits';
import { Dialog } from '../../ui/Dialog';
import { TEMPLATES, templateThumbnail } from '../templates/catalog';

interface Option {
  id: string;
  name: string;
  thumbnail: string;
  build: () => NoxaraDocument;
  pages: number;
}

function OptionGrid({ options, testId }: { options: Option[]; testId: string }) {
  const close = () => useEditor.setState({ insertPagesOpen: false });
  return (
    <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4" data-insertar={testId}>
      {options.map((option) => (
        <li key={option.id}>
          <button
            type="button"
            className="group block w-full text-left"
            aria-label={t.editor.insertPages.insert(option.name, t.common.pages(option.pages))}
            onClick={() => {
              close();
              insertPagesFrom(option.build());
            }}
          >
            <span className="flex aspect-square items-center justify-center overflow-hidden border border-line bg-raised group-hover:border-highlight">
              <Thumb svg={option.thumbnail} className="max-h-full max-w-full object-contain" />
            </span>
            <span className="mt-1 block truncate text-xs font-medium">{option.name}</span>
            <span className="block text-xs text-muted">{t.common.pages(option.pages)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function InsertPagesDialog() {
  const open = useEditor((state) => state.insertPagesOpen);
  const mine = useData((state) => state.templates);
  if (!open) return null;
  const close = () => useEditor.setState({ insertPagesOpen: false });
  const own: Option[] = mine.map((record) => ({
    id: record.id,
    name: record.name,
    thumbnail: record.thumbnail || renderThumbnail(record.doc),
    build: () => record.doc,
    pages: record.doc.pages.length,
  }));
  const included: Option[] = TEMPLATES.map((template) => ({
    id: template.id,
    name: template.name,
    thumbnail: templateThumbnail(template),
    build: template.build,
    pages: template.build().pages.length,
  }));
  return (
    <Dialog wide title={t.editor.insertPages.title} onClose={close}>
      <p className="text-sm text-muted">{t.editor.insertPages.lead}</p>
      <div className="mt-4 max-h-[60vh] overflow-y-auto pr-1">
        <SectionLabel as="h3">{t.editor.insertPages.mine}</SectionLabel>
        {own.length === 0 ? <p className="mt-2 text-sm text-muted">{t.editor.insertPages.mineEmpty}</p> : <OptionGrid options={own} testId="mias" />}
        <div className="mt-6">
          <SectionLabel as="h3">{t.editor.insertPages.included}</SectionLabel>
          <OptionGrid options={included} testId="incluidas" />
        </div>
      </div>
    </Dialog>
  );
}
