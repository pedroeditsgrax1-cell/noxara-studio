// Vista de «Expandir imagen»: el lienzo nuevo con la foto en su sitio (lo nuevo, a cuadros) antes
// de expandir, y el resultado después. Una marca discontinua enseña dónde estaba la foto.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { expandedSize } from '../../core/expand/plan';
import { t } from '../../i18n/es-MX';
import { useExpand } from '../../state/expand/store';
import { useObjectUrl } from '../../ui/hooks';
import { fitRect } from '../photo/view-math';

function useArea(): [RefObject<HTMLDivElement | null>, { width: number; height: number }] {
  const ref = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setArea({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, []);
  return [ref, area];
}

export function ExpandView({ actions }: { actions?: ReactNode }) {
  const source = useExpand((state) => state.source);
  const margins = useExpand((state) => state.margins);
  const result = useExpand((state) => state.result);
  const showFrame = useExpand((state) => state.showFrame);
  const sourceUrl = useObjectUrl(source?.blob);
  const resultUrl = useObjectUrl(result?.blob);
  const [ref, area] = useArea();

  // El resultado manda (con sus márgenes); sin él, los márgenes elegidos.
  const shown = result?.margins ?? margins;
  const size = source ? expandedSize(source, shown) : null;
  const box = size && area.width > 0 ? fitRect(size.width / size.height, area) : null;
  const inner =
    source && size
      ? {
          left: `${(shown.left / size.width) * 100}%`,
          top: `${(shown.top / size.height) * 100}%`,
          width: `${(source.width / size.width) * 100}%`,
          height: `${(source.height / size.height) * 100}%`,
        }
      : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-accent px-3 py-2 text-xs">
        <label className="flex items-center gap-2 text-soft">
          <input type="checkbox" className="accent-highlight" checked={showFrame} data-expand="marco" onChange={(event) => useExpand.setState({ showFrame: event.target.checked })} />
          {t.expand.view.frame}
        </label>
        {!result && <p className="min-w-0 flex-1 text-muted">{t.expand.view.empty}</p>}
        {actions && <div className="ml-auto">{actions}</div>}
      </div>
      <div ref={ref} className="photo-stage relative min-h-0 flex-1 overflow-hidden" role="region" aria-label={t.expand.view.label}>
        {box && inner && (
          <div className="checker absolute" style={{ left: box.x, top: box.y, width: box.width, height: box.height }} data-expand="lienzo">
            {result && resultUrl ? (
              <img src={resultUrl} alt="" decoding="async" data-expand="vista" className="absolute inset-0 size-full" />
            ) : (
              sourceUrl && <img src={sourceUrl} alt="" decoding="async" data-expand="vista-original" className="absolute" style={inner} />
            )}
            {showFrame && <div aria-hidden className="absolute border border-dashed border-highlight outline outline-1 outline-ground" style={inner} />}
          </div>
        )}
      </div>
    </div>
  );
}
