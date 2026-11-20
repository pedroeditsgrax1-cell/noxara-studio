import { useEffect, useMemo, useState } from 'react';
import { templateRaster } from './raster';
import { useNavigate } from 'react-router-dom';
import { cloneDocument } from '../../core/document/create';
import { renderPageSvg } from '../../core/preview/svg';
import { t } from '../../i18n/es-MX';
import { Thumb } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { formatSize } from '../../ui/format';
import { useBusy } from '../../ui/hooks';
import { createAndOpen } from '../projects/actions';
import { tileRatio } from '../projects/ProjectTile';
import { templateThumbnail, type TemplateEntry } from './catalog';

/** Miniatura real (dibujada por el motor) cuando llega; antes, la SVG aproximada. */
function useRaster(template: TemplateEntry): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void templateRaster(template).then((next) => alive && setUrl(next));
    return () => {
      alive = false;
    };
  }, [template]);
  return url;
}

export function TemplateTile({ template, onOpen }: { template: TemplateEntry; onOpen: () => void }) {
  const raster = useRaster(template);
  return (
    <button
      type="button"
      aria-label={t.templates.openDetails(template.name)}
      onClick={onOpen}
      className="group block w-full text-left"
      data-plantilla={template.id}
    >
      <span
        className="relative flex overflow-hidden border border-line bg-raised transition-colors duration-150 group-hover:border-highlight"
        style={{ aspectRatio: tileRatio(template.width, template.height) }}
      >
        {raster ? (
          <img src={raster} alt="" draggable={false} className="size-full object-contain" data-miniatura-real="" />
        ) : (
          <Thumb svg={templateThumbnail(template)} className="size-full object-contain" />
        )}
        {(template.animated || template.pages > 1) && (
          <span className="template-badge">{template.animated ? t.redes.animatedBadge : t.redes.pagesBadge(template.pages)}</span>
        )}
      </span>
      <span className="mt-2 block truncate text-sm font-medium">{template.name}</span>
      <span className="block truncate text-xs text-muted">{t.redes.categories[template.category]}</span>
    </button>
  );
}

/** Muestra todas las páginas y crea un proyecto real con ese contenido. */
export function TemplateDialog({ template, onClose }: { template: TemplateEntry; onClose: () => void }) {
  const navigate = useNavigate();
  const [busy, run] = useBusy();
  const doc = useMemo(() => template.build(), [template]);
  const pages = useMemo(
    () => doc.pages.map((page) => ({ id: page.id, svg: renderPageSvg(doc, page, { maxSize: 720 }) })),
    [doc],
  );
  // Mejora, bloque 5: las páginas dibujadas por el motor (tipografías reales) en cuanto estén.
  const [rasters, setRasters] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    void (async () => {
      const { renderPageBlob } = await import('../../editor-engine');
      for (const page of doc.pages) {
        if (!alive) return;
        const blob = await renderPageBlob(doc, page, async () => undefined, { scale: 720 / Math.max(doc.width, doc.height), type: 'image/jpeg', quality: 0.88 }).catch(() => null);
        if (!blob || !alive) continue;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        setRasters((current) => ({ ...current, [page.id]: url }));
      }
    })();
    return () => {
      alive = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [doc]);

  const use = () =>
    void run(async () => {
      await createAndOpen(cloneDocument(doc), navigate, t.templates.created);
      onClose();
    });

  return (
    <Dialog title={template.name} onClose={onClose} wide>
      <p className="mb-4 text-sm text-muted">
        {t.templates.details(t.kinds[doc.kind], formatSize(doc.width, doc.height), t.common.pages(doc.pages.length))}
      </p>
      <ul className="flex gap-3 overflow-x-auto pb-2">
        {pages.map((page, index) => (
          <li key={page.id} className="flex-none">
            {rasters[page.id] ? (
              <img
                src={rasters[page.id]}
                alt={`${t.templates.preview(template.name)}, ${t.templates.pagePreview(index + 1)}`}
                draggable={false}
                className="max-h-[50vh] w-auto max-w-full border border-line"
              />
            ) : (
              <Thumb
                svg={page.svg}
                alt={`${t.templates.preview(template.name)}, ${t.templates.pagePreview(index + 1)}`}
                className="max-h-[50vh] w-auto max-w-full border border-line"
              />
            )}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-end">
        <Button variant="primary" disabled={busy} onClick={use} data-autofocus>
          {busy ? t.templates.using : t.templates.use}
        </Button>
      </div>
    </Dialog>
  );
}
