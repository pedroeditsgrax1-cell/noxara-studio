// Peso estimado de una exportación de imágenes, SVG o PDF antes de exportar (Etapa 10). Codifica
// una muestra pequeña de la primera página elegida con los mismos ajustes y la lleva a las medidas
// pedidas. El SVG se genera entero (es texto: su peso no depende de la escala).
import { useEffect, useMemo, useState } from 'react';
import { estimateImageBytes } from '../../core/export/image';
import type { NoxaraDocument, Page } from '../../core/document/model';
import type { BlobOptions } from '../../editor-engine';
import { SampleCache } from './actions';

export type EstimateSpec =
  | { kind: 'image'; options: BlobOptions; pixels: number; pages: number }
  | { kind: 'svg'; bare: boolean; pages: number };

/** PDF: cada página lleva su imagen y unos cientos de bytes de estructura. */
export const PDF_PAGE_OVERHEAD = 400;

const DEBOUNCE_MS = 250;

export function useWeightEstimate(doc: NoxaraDocument | null, page: Page | undefined, spec: EstimateSpec | null): { bytes: number | null; pending: boolean; failed: boolean } {
  const cache = useMemo(() => (doc ? new SampleCache(doc) : null), [doc]);
  useEffect(() => () => cache?.dispose(), [cache]);
  const key = spec && page ? `${page.id}|${JSON.stringify(spec)}` : '';
  const [result, setResult] = useState<{ key: string; bytes: number | null }>({ key: '', bytes: null });

  useEffect(() => {
    if (!key || !spec || !page || !cache) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        let bytes: number | null = null;
        if (spec.kind === 'svg') {
          const one = await cache.svgBytes(page, spec.bare);
          bytes = one === null ? null : one * spec.pages;
        } else {
          const sample = await cache.sample(page, spec.options);
          bytes = sample ? estimateImageBytes(sample, spec.pixels, spec.pages) : null;
        }
        if (alive) setResult({ key, bytes });
      })();
    }, DEBOUNCE_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // `key` resume `spec` y la página: no hace falta depender de ellos aparte.
  }, [key, cache]);

  const pending = Boolean(key) && result.key !== key;
  return { bytes: pending ? null : result.bytes, pending, failed: !pending && Boolean(key) && result.bytes === null };
}
