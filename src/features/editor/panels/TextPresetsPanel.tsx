// Textos listos (mejora, bloque 5): títulos animados que se añaden con un clic y estilos de
// subtítulo (grande con contorno, caja de fondo, palabra resaltada…). Va en su propio trozo.
import { useEffect, useMemo, useState } from 'react';
import type { TextObject } from '../../../core/document/model';
import { highlightRanges } from '../../../core/document/text-style';
import {
  ANIMATED_TITLE_IDS,
  SAMPLE_BACKDROP,
  SUBTITLE_STYLE_IDS,
  animatedTitle,
  subtitleStylePatch,
  type AnimatedTitleId,
  type SubtitleStyleId,
} from '../../../core/video/text-presets';
import { ensureFamily } from '../../../fonts/registry';
import { t } from '../../../i18n/es-MX';
import { insertAnimatedTitle } from '../../../state/editor/titles';
import { useEditor } from '../../../state/editor/store';
import { applySubtitlePreset } from '../../../state/editor/video';
import { toastSuccess } from '../../../state/toasts';
import { boxSampleStyle, textSampleStyle } from './text-sample';
import { closeOnPhone } from './phone';

const SAMPLE_PAGE = { width: 1080, height: 1080 };
const SAMPLE_BASE = { id: 'muestra', name: '', rotation: 0, opacity: 1, locked: false, visible: true, shadow: null };

/** El primer texto de cada título, para su muestra. */
function titleSample(id: AnimatedTitleId): TextObject | null {
  const words = t.redes.titles[id];
  const objects = animatedTitle(id, SAMPLE_PAGE, true, 0, words, (count) => Array.from({ length: count }, () => SAMPLE_BASE));
  return objects.find((object): object is TextObject => object.type === 'text') ?? null;
}

function useFontsReady(families: readonly string[]): number {
  const [ready, setReady] = useState(0);
  useEffect(() => {
    let alive = true;
    for (const family of new Set(families)) {
      void ensureFamily(family, async () => undefined).then(() => alive && setReady((count) => count + 1));
    }
    return () => {
      alive = false;
    };
  }, [families]);
  return ready;
}

function SubtitleSample({ id }: { id: SubtitleStyleId }) {
  const text = t.redes.subtitleSampleShort;
  const patch = subtitleStylePatch(id, { text }, SAMPLE_PAGE);
  const size = 15;
  const marked = new Set(highlightRanges(text, patch.highlight).map((span) => span.index));
  const words = text.split(' ');
  return (
    <span className="preset-sample" style={{ background: SAMPLE_BACKDROP }} aria-hidden>
      <span style={textSampleStyle(patch, size)}>
        <span style={boxSampleStyle(patch, size)}>
          {words.map((word, index) => (
            <span key={index} style={marked.has(index) && patch.highlight ? { color: patch.highlight.color } : undefined}>
              {index > 0 ? ' ' : ''}
              {word}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

export default function TextPresetsPanel() {
  const readOnly = useEditor((state) => state.readOnly);
  const samples = useMemo(() => new Map(ANIMATED_TITLE_IDS.map((id) => [id, titleSample(id)] as const)), []);
  const families = useMemo(
    () => [
      ...[...samples.values()].flatMap((sample) => (sample ? [sample.fontFamily] : [])),
      ...SUBTITLE_STYLE_IDS.map((id) => subtitleStylePatch(id, { text: '' }, SAMPLE_PAGE).fontFamily ?? 'Inter Variable'),
    ],
    [samples],
  );
  useFontsReady(families);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-3" data-textos-listos="">
      <section className="px-3 py-2" aria-labelledby="titulos-animados">
        <h3 id="titulos-animados" className="panel-heading mb-1">
          {t.redes.titlesTitle}
        </h3>
        <p className="mb-2 text-xs text-soft">{t.redes.titlesHint}</p>
        <ul className="grid grid-cols-2 gap-1">
          {ANIMATED_TITLE_IDS.map((id) => {
            const sample = samples.get(id);
            const label = t.redes.titles[id].label;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="preset-tile"
                  disabled={readOnly}
                  aria-label={t.redes.titleInsert(label)}
                  data-titulo-animado={id}
                  onClick={() =>
                    void insertAnimatedTitle(id).then((ids) => {
                      if (ids.length === 0) return;
                      toastSuccess(t.redes.titleAdded(label));
                      closeOnPhone();
                    })
                  }
                >
                  <span className="preset-sample preset-sample-title" aria-hidden>
                    <span className="block truncate" style={{ fontFamily: sample ? `"${sample.fontFamily}", "Inter Variable", sans-serif` : undefined, fontWeight: sample?.fontWeight, fontStyle: sample?.italic ? 'italic' : undefined }}>
                      {t.redes.titles[id].main}
                    </span>
                  </span>
                  <span className="preset-name">{label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="border-t border-tint-strong px-3 py-2" aria-labelledby="estilos-subtitulo">
        <h3 id="estilos-subtitulo" className="panel-heading mb-1">
          {t.redes.subtitleStylesTitle}
        </h3>
        <p className="mb-2 text-xs text-soft">{t.redes.subtitleStylesHint}</p>
        <ul className="grid gap-1">
          {SUBTITLE_STYLE_IDS.map((id) => (
            <li key={id}>
              <button
                type="button"
                className="preset-tile preset-tile-wide"
                disabled={readOnly}
                aria-label={t.redes.subtitleStyleChoose(t.redes.subtitleStyles[id])}
                data-estilo-subtitulo={id}
                onClick={() => void applySubtitlePreset(id).then((mode) => mode && closeOnPhone())}
              >
                <SubtitleSample id={id} />
                <span className="preset-name">{t.redes.subtitleStyles[id]}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
