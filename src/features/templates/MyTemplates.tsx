// «Mis plantillas» (Etapa 8): las que guardó la persona, en Plantillas y en Crear diseño.
import { MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { renderPageSvg, renderThumbnail } from '../../core/preview/svg';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import type { TemplateRecord } from '../../storage/types';
import { SectionLabel, Thumb } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { formatSize } from '../../ui/format';
import { useBusy } from '../../ui/hooks';
import { Menu } from '../../ui/Menu';
import { tileRatio } from '../projects/ProjectTile';
import { createFromTemplate, deleteTemplateWithConfirm, renameTemplateWithPrompt } from './mine';

function MyTemplateTile({ record, onOpen }: { record: TemplateRecord; onOpen: () => void }) {
  const items = [
    { label: t.myTemplates.use, icon: <Plus size={15} aria-hidden />, onSelect: onOpen },
    { label: t.myTemplates.rename, icon: <Pencil size={15} aria-hidden />, onSelect: () => void renameTemplateWithPrompt(record) },
    { label: t.myTemplates.delete, icon: <Trash2 size={15} aria-hidden />, onSelect: () => void deleteTemplateWithConfirm(record) },
  ];
  return (
    <div className="relative min-w-0" data-mi-plantilla={record.id}>
      <button type="button" aria-label={t.myTemplates.open(record.name)} onClick={onOpen} className="group block w-full text-left">
        <span
          className="flex overflow-hidden border border-line bg-raised transition-colors duration-150 group-hover:border-highlight"
          style={{ aspectRatio: tileRatio(record.doc.width, record.doc.height) }}
        >
          <Thumb svg={record.thumbnail || renderThumbnail(record.doc)} className="size-full object-contain" />
        </span>
        <span className="mt-2 block truncate text-sm font-medium">{record.name}</span>
        <span className="block truncate text-xs text-muted">
          {t.kinds[record.doc.kind]} · {t.common.pages(record.doc.pages.length)}
        </span>
      </button>
      <div className="absolute top-1 right-1">
        <Menu
          label={t.myTemplates.actions(record.name)}
          items={items}
          trigger={<MoreHorizontal size={16} aria-hidden />}
          triggerClassName="size-8 bg-accent text-on-accent hover:bg-accent-hover hover:text-on-accent-hover"
        />
      </div>
    </div>
  );
}

/** Todas las páginas de la plantilla y el botón que crea el diseño. */
function MyTemplateDialog({ record, onClose }: { record: TemplateRecord; onClose: () => void }) {
  const navigate = useNavigate();
  const [busy, run] = useBusy();
  const pages = useMemo(
    () => record.doc.pages.map((page) => ({ id: page.id, svg: renderPageSvg(record.doc, page, { maxSize: 720 }) })),
    [record],
  );
  return (
    <Dialog title={record.name} onClose={onClose} wide>
      <p className="mb-4 text-sm text-muted">
        {t.templates.details(t.kinds[record.doc.kind], formatSize(record.doc.width, record.doc.height), t.common.pages(record.doc.pages.length))}
      </p>
      <ul className="flex gap-3 overflow-x-auto pb-2">
        {pages.map((page, index) => (
          <li key={page.id} className="flex-none">
            <Thumb
              svg={index === 0 && record.thumbnail ? record.thumbnail : page.svg}
              alt={`${t.templates.preview(record.name)}, ${t.templates.pagePreview(index + 1)}`}
              className="max-h-[50vh] w-auto max-w-full border border-line"
            />
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-end">
        <Button
          variant="primary"
          disabled={busy}
          data-autofocus
          onClick={() =>
            void run(async () => {
              await createFromTemplate(record, navigate);
              onClose();
            })
          }
        >
          {busy ? t.templates.using : t.myTemplates.use}
        </Button>
      </div>
    </Dialog>
  );
}

/** Sección de plantillas propias. Sin plantillas, explica cómo crearlas. */
export function MyTemplatesSection({ query = '', showEmpty = true, className = 'mb-10' }: { query?: string; showEmpty?: boolean; className?: string }) {
  const templates = useData((state) => state.templates);
  const [selected, setSelected] = useState<TemplateRecord | null>(null);
  const needle = query.trim().toLocaleLowerCase('es-MX');
  const visible = needle === '' ? templates : templates.filter((record) => record.name.toLocaleLowerCase('es-MX').includes(needle));
  if (templates.length === 0 && !showEmpty) return null;
  return (
    <section aria-label={t.myTemplates.title} data-mis-plantillas="" className={className}>
      <SectionLabel>{t.myTemplates.title}</SectionLabel>
      {templates.length === 0 ? (
        <p className="mt-3 max-w-xl text-sm text-muted">{t.myTemplates.empty}</p>
      ) : (
        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] items-end gap-x-4 gap-y-8 md:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
          {visible.map((record) => (
            <li key={record.id}>
              <MyTemplateTile record={record} onOpen={() => setSelected(record)} />
            </li>
          ))}
        </ul>
      )}
      {selected && <MyTemplateDialog record={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}
