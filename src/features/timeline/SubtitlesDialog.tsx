// Subtítulos escritos a mano (mejora, bloque 2): lista con texto, inicio y final de cada uno,
// añadir en el cabezal, importar y descargar .srt, igualar el estilo. Cada subtítulo es un texto
// en la pista de subtítulos: se ve igual en la vista previa, la presentación y el video.
import { Captions, Crosshair, Download, Paintbrush, Plus, Trash2, Upload } from 'lucide-react';
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { formatTime } from '../../core/animation/timeline';
import { pageDuration } from '../../core/document/model';
import { formatSrt, parseSrt } from '../../core/video/subtitles';
import { t } from '../../i18n/es-MX';
import { seekTo, useAnimation } from '../../state/animation';
import { currentPage, useEditor } from '../../state/editor/store';
import { addSubtitle, applySubtitlePreset, applySubtitleStyle, deleteClipById, importCues, patchSubtitle, subtitleCues, writtenCues } from '../../state/editor/video';
import { SUBTITLE_STYLE_IDS } from '../../core/video/text-presets';
import { toastErrorText, toastSuccess } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { downloadBlob } from '../../ui/download';
import { NumberField } from '../editor/panels/fields';

const AutoSubtitles = lazy(() => import('../subtitles/AutoSubtitles'));

function CueText({ id, text, label, disabled }: { id: string; text: string; label: string; disabled: boolean }) {
  const fieldId = useId();
  const [draft, setDraft] = useState(text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const focusCue = useAnimation((state) => state.focusCue);
  useEffect(() => setDraft(text), [text]);
  // Mejora, bloque 4: el subtítulo recién añadido se escribe sin buscarlo.
  useEffect(() => {
    if (focusCue !== id) return;
    ref.current?.focus();
    ref.current?.scrollIntoView({ block: 'nearest' });
    useAnimation.setState({ focusCue: null });
  }, [focusCue, id]);
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={fieldId} className="field-label">
        {label}
      </label>
      <textarea
        ref={ref}
        id={fieldId}
        className="panel-input min-h-[2.5rem] resize-y"
        rows={2}
        value={draft}
        disabled={disabled}
        maxLength={2000}
        placeholder={t.video.subtitlePlaceholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => draft !== text && patchSubtitle(id, { text: draft })}
        data-subtitulo-texto={id}
      />
      {text.trim() === '' && <p className="mt-1 text-xs text-muted" data-subtitulo-vacio={id}>{t.video.subtitleEmpty}</p>}
    </div>
  );
}

export function SubtitlesDialog() {
  const open = useAnimation((state) => state.subtitles);
  const page = useEditor((state) => currentPage(state));
  const doc = useEditor((state) => state.doc);
  const readOnly = useEditor((state) => state.readOnly);
  const selection = useEditor((state) => state.selection);
  const fileRef = useRef<HTMLInputElement>(null);
  if (!open || !page || !doc) return null;
  const close = () => useAnimation.setState({ subtitles: false });
  const cues = subtitleCues(page);
  const duration = pageDuration(page);
  const styleSource = cues.find((cue) => selection.includes(cue.id)) ?? cues[0];

  return (
    <Dialog wide title={t.video.subtitlesTitle} onClose={close}>
      <p className="text-sm text-soft">{t.video.subtitlesHint}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" disabled={readOnly} onClick={() => addSubtitle()} data-anadir-subtitulo="">
          <Plus size={15} aria-hidden />
          {t.video.addSubtitleAt(formatTime(useAnimation.getState().time))}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".srt,.vtt,text/plain,application/x-subrip"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          data-importar-srt=""
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            if (file.size > 2_000_000) {
              toastErrorText(t.video.srtTooBig);
              return;
            }
            const parsed = parseSrt(await file.text());
            if (parsed.length === 0) {
              toastErrorText(t.video.srtEmpty);
              return;
            }
            const added = importCues(parsed);
            toastSuccess(t.video.srtImported(added));
          }}
        />
        <Button disabled={readOnly} onClick={() => fileRef.current?.click()}>
          <Upload size={15} aria-hidden />
          {t.video.importSrt}
        </Button>
        <Button
          disabled={cues.length === 0}
          onClick={() => downloadBlob(new Blob([formatSrt(writtenCues(page))], { type: 'application/x-subrip' }), `${doc.name || 'subtitulos'}.srt`)}
          data-descargar-srt=""
        >
          <Download size={15} aria-hidden />
          {t.video.exportSrt}
        </Button>
        <Button disabled={readOnly || !styleSource || cues.length < 2} onClick={() => styleSource && applySubtitleStyle(styleSource.id)}>
          <Paintbrush size={15} aria-hidden />
          {t.video.sameStyle}
        </Button>
      </div>
      {/* Mejora, bloque 5: estilos listos para todos los subtítulos de la página. */}
      <div className="mt-3" role="group" aria-label={t.redes.subtitleStylesTitle}>
        <p className="field-label">{t.redes.subtitleStylesTitle}</p>
        <div className="flex flex-wrap gap-1">
          {SUBTITLE_STYLE_IDS.map((id) => (
            <button key={id} type="button" className="chip" disabled={readOnly || cues.length === 0} data-estilo-dialogo={id} onClick={() => void applySubtitlePreset(id)}>
              {t.redes.subtitleStyles[id]}
            </button>
          ))}
        </div>
      </div>
      {cues.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{t.video.noSubtitles}</p>
      ) : (
        <ol className="mt-4 grid max-h-[46vh] gap-2 overflow-y-auto pr-1" aria-label={t.video.subtitlesList}>
          {cues.map((cue, index) => (
            <li key={cue.id} className="grid gap-2 border border-line p-2 sm:grid-cols-[6.5rem_6.5rem_minmax(0,1fr)_auto]" data-subtitulo={cue.id}>
              <NumberField
                label={t.video.cueStart(index + 1)}
                value={cue.start / 1000}
                min={0}
                max={600}
                digits={2}
                suffix={t.animation.seconds}
                disabled={readOnly}
                onCommit={(value) => patchSubtitle(cue.id, { start: value * 1000 })}
              />
              <NumberField
                label={t.video.cueEnd(index + 1)}
                value={cue.end / 1000}
                min={0.1}
                max={600}
                digits={2}
                suffix={t.animation.seconds}
                disabled={readOnly}
                onCommit={(value) => patchSubtitle(cue.id, { end: value * 1000 })}
              />
              <CueText id={cue.id} text={cue.text} label={t.video.cueText(index + 1)} disabled={readOnly} />
              <div className="flex items-end gap-1">
                <button
                  type="button"
                  className="panel-icon"
                  aria-label={t.video.cueGo(index + 1)}
                  title={t.video.cueGo(index + 1)}
                  onClick={() => {
                    useEditor.setState({ selection: [cue.id] });
                    seekTo(Math.min(duration, cue.start));
                  }}
                >
                  <Crosshair size={15} aria-hidden />
                </button>
                <button type="button" className="panel-icon" aria-label={t.video.cueRemove(index + 1)} title={t.video.cueRemove(index + 1)} disabled={readOnly} onClick={() => deleteClipById(cue.id, false)}>
                  <Trash2 size={15} aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <section className="mt-5 border-t border-line pt-3" aria-labelledby="auto-subtitulos">
        <h3 id="auto-subtitulos" className="flex items-center gap-2 text-sm font-semibold">
          <Captions size={15} aria-hidden />
          {t.video.autoTitle}
        </h3>
        {/* Mejora, bloque 7: subtítulos automáticos con Whisper en el equipo (trozo aparte). */}
        <Suspense fallback={<p className="mt-2 text-xs text-soft">{t.elements.loading}</p>}>
          <AutoSubtitles />
        </Suspense>
      </section>
    </Dialog>
  );
}
