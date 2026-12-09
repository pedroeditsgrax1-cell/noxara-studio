// Diálogo de exportar (Etapas 8, 9 y 10): formato, páginas o rango y ajustes de cada formato. Solo
// ofrece lo que funciona de verdad: PNG, JPG, WebP y SVG (una imagen o un ZIP), PDF, vídeo MP4 y
// WebM (si el navegador sabe codificarlos; si no, aparecen desactivados con la razón), GIF animado
// y el proyecto editable. Antes de exportar dice las medidas y cuánto pesará más o menos.
import { useEffect, useId, useMemo, useState } from 'react';
import { timelineAudioItems } from '../../core/animation/media';
import { buildTimeline, formatTime, frameCount } from '../../core/animation/timeline';
import { collectPageFontIds, collectPageVideoIds, type NoxaraDocument } from '../../core/document/model';
import { parsePageRange } from '../../core/document/page-range';
import { pageIsAnimated } from '../../core/animation/evaluate';
import {
  DEFAULT_IMAGE_QUALITY,
  DEFAULT_JPEG_PAPER,
  IMAGE_MIME,
  encoderQuality,
  hasQuality,
  type ImageFormat,
} from '../../core/export/image';
import { IMAGE_SCALES, PDF_RESOLUTIONS, pagePoints, rasterPlan, scaleForResolution, sizePlan, type PdfResolution } from '../../core/export/plan';
import {
  GIF_FPS,
  GIF_HEAVY_BYTES,
  GIF_SIDES,
  VIDEO_FPS,
  VIDEO_QUALITIES,
  VIDEO_RESOLUTIONS,
  estimateGifBytes,
  estimateMp4Bytes,
  gifSize,
  videoBitrate,
  videoSize,
  type VideoContainer,
  type VideoQuality,
  type VideoResolution,
} from '../../core/export/video';
import { t } from '../../i18n/es-MX';
import { flushNow } from '../../state/editor/session';
import { currentPage, useEditor } from '../../state/editor/store';
import { toastErrorText } from '../../state/toasts';
import { getAsset } from '../../storage/assets';
import type { ProjectMeta } from '../../storage/types';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { formatBytes, formatDecimal, formatInt } from '../../ui/format';
import { useBusy } from '../../ui/hooks';
import { saveEditableFile } from '../projects/actions';
import { PDF_JPEG_QUALITY, blobOptions, exportImages, exportPdf, exportSvg, type PdfCompression } from './actions';
import { PDF_PAGE_OVERHEAD, useWeightEstimate, type EstimateSpec } from './estimate';
import { Check, Choice, CustomSize, Group, QualitySlider } from './parts';
import { imageSupport, type ImageSupport } from './support';
import { canWriteToDisk, exportGif, exportSpriteSheet, exportVideo, pickVideoFile, sampleVideoBytes, SPRITE_GRIDS, SPRITE_SHEET_SIDE, spriteCell, videoEstimateTotal, videoSupport, type SpriteGrid, type VideoSupport } from './video';

type Format = ImageFormat | 'svg' | 'pdf' | 'pptx' | 'mp4' | 'webm' | 'gif' | 'sprites' | 'noxara';
type Which = 'current' | 'all' | 'range';
type ScaleChoice = (typeof IMAGE_SCALES)[number] | 'custom';

const FORMAT_GROUPS: readonly { id: string; formats: readonly Format[] }[] = [
  { id: 'image', formats: ['png', 'jpeg', 'webp', 'svg'] },
  { id: 'document', formats: ['pdf', 'pptx'] },
  { id: 'motion', formats: ['mp4', 'webm', 'gif', 'sprites'] },
  { id: 'project', formats: ['noxara'] },
];
const RASTER: readonly Format[] = ['png', 'jpeg', 'webp'];
const MOVING: readonly Format[] = ['mp4', 'webm', 'gif', 'sprites'];
const VIDEO: readonly Format[] = ['mp4', 'webm'];

function defaultResolution(doc: NoxaraDocument): PdfResolution {
  return doc.dpi >= 300 ? 300 : 150;
}

/** Mejora, bloque 4: un proyecto de video (por su tipo o porque lleva video o audio) exporta MP4. */
export function isVideoProject(doc: NoxaraDocument | null): boolean {
  if (!doc) return false;
  return doc.kind === 'video' || (doc.audio ?? []).length > 0 || doc.pages.some((page) => collectPageVideoIds(page).length > 0);
}

/** Peso de un video medido con una muestra codificada de verdad (ver `sampleVideoBytes`). */
function useVideoSample(doc: NoxaraDocument | null, pages: readonly number[], spec: { container: VideoContainer; resolution: VideoResolution; fps: number; quality: VideoQuality } | null) {
  const key = doc && spec ? JSON.stringify([pages, spec]) : '';
  const [result, setResult] = useState<{ key: string; bytes: number | null }>({ key: '', bytes: null });
  useEffect(() => {
    if (!key || !doc || !spec) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void sampleVideoBytes(doc, pages, spec, controller.signal).then((bytes) => {
        if (!controller.signal.aborted) setResult({ key, bytes });
      });
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // `key` resume las páginas y los ajustes.
  }, [key, doc]);
  const pending = Boolean(key) && result.key !== key;
  return { bytes: pending ? null : result.bytes, pending };
}

export default function ExportDialog({ meta }: { meta: ProjectMeta }) {
  const doc = useEditor((state) => state.doc);
  const page = useEditor((state) => currentPage(state));
  const close = () => useEditor.setState({ exportOpen: false });
  const ids = useId();
  const total = doc?.pages.length ?? 0;
  const currentIndex = Math.max(0, doc?.pages.findIndex((item) => item.id === page?.id) ?? 0);
  const [format, setFormat] = useState<Format>(() => (isVideoProject(doc) ? 'mp4' : total > 1 ? 'pdf' : 'png'));
  const [which, setWhich] = useState<Which>(total > 1 ? 'all' : 'current');
  const [range, setRange] = useState(total > 1 ? `1-${total}` : '1');
  // Imágenes (Etapa 10).
  const [scale, setScale] = useState<ScaleChoice>(1);
  const [custom, setCustom] = useState(() => ({ width: doc?.width ?? 1, height: doc?.height ?? 1, keepRatio: true }));
  const [quality, setQuality] = useState(Math.round(DEFAULT_IMAGE_QUALITY * 100));
  const [lossless, setLossless] = useState(false);
  const [removeBackground, setRemoveBackground] = useState(false);
  const [paper, setPaper] = useState(DEFAULT_JPEG_PAPER);
  // PDF.
  const [resolution, setResolution] = useState<PdfResolution>(() => (doc ? defaultResolution(doc) : 150));
  const [compression, setCompression] = useState<PdfCompression>('jpeg');
  const [pdfQuality, setPdfQuality] = useState(Math.round(PDF_JPEG_QUALITY * 100));
  // Vídeo y GIF.
  const [videoResolution, setVideoResolution] = useState<VideoResolution>('1080');
  const [fps, setFps] = useState<number>(30);
  const [videoQuality, setVideoQuality] = useState<VideoQuality>('high');
  const [toDisk, setToDisk] = useState(false);
  const [gifSide, setGifSide] = useState<number>(480);
  const [gifFps, setGifFps] = useState<number>(15);
  const [gifLoop, setGifLoop] = useState(true);
  const [spriteGrid, setSpriteGrid] = useState<SpriteGrid>(4);
  const [support, setSupport] = useState<Record<VideoContainer, VideoSupport | null>>({ mp4: null, webm: null });
  const [images, setImages] = useState<ImageSupport | null>(null);
  const [blockedFonts, setBlockedFonts] = useState<string[]>([]);
  const [busy, run] = useBusy();

  const parsed = useMemo(() => parsePageRange(range, total), [range, total]);
  const size = doc ? videoSize(doc, videoResolution) : { width: 2, height: 2, scale: 1, capped: false };
  const bitrate = videoBitrate(size.width, size.height, fps, videoQuality);

  // ¿Puede este navegador hacer MP4 y WebM con estas medidas? Se pregunta al codificador.
  useEffect(() => {
    let alive = true;
    setSupport({ mp4: null, webm: null });
    void Promise.all([videoSupport('mp4', size.width, size.height, fps, bitrate), videoSupport('webm', size.width, size.height, fps, bitrate)]).then(([mp4, webm]) => {
      if (alive) setSupport({ mp4, webm });
    });
    return () => {
      alive = false;
    };
  }, [size.width, size.height, fps, bitrate]);

  useEffect(() => {
    let alive = true;
    void imageSupport().then((result) => {
      if (alive) setImages(result);
    });
    return () => {
      alive = false;
    };
  }, []);

  const pages = !doc ? [] : which === 'current' ? [currentIndex] : which === 'all' ? doc.pages.map((_, index) => index) : parsed.ok ? parsed.pages : [];
  const pagesKey = pages.join(',');

  // Tipografías importadas cuya licencia no deja incluirlas en el SVG.
  useEffect(() => {
    if (format !== 'svg' || !doc) return;
    let alive = true;
    const chosen = pagesKey
      .split(',')
      .filter(Boolean)
      .map((index) => doc.pages[Number(index)])
      .filter((item) => item !== undefined);
    const fontIds = [...new Set(chosen.flatMap(collectPageFontIds))];
    void Promise.all(fontIds.map((id) => getAsset(id))).then((assets) => {
      if (alive) setBlockedFonts(assets.filter((asset) => asset && asset.embeddable === false).map((asset) => asset?.name ?? ''));
    });
    return () => {
      alive = false;
    };
  }, [format, doc, pagesKey]);

  const firstPage = doc?.pages[pages[0] ?? -1];
  const imageSize =
    !doc ? null : scale === 'custom' ? sizePlan(doc, custom.width, custom.height) : { ...rasterPlan(doc, scale), stretched: false };
  const pdfPlan = doc ? rasterPlan(doc, scaleForResolution(doc, resolution)) : null;
  const raster = RASTER.includes(format);
  const imageFormat: ImageFormat = raster ? (format as ImageFormat) : 'png';

  // Peso estimado: imágenes, SVG y PDF se calculan con una muestra; vídeo y GIF, con una cuenta.
  const estimateSpec: EstimateSpec | null = useMemo(() => {
    if (!doc || pages.length === 0) return null;
    if (raster && imageSize) {
      const options = blobOptions({ format: imageFormat, quality: quality / 100, lossless, transparent: removeBackground, paper });
      return { kind: 'image', options, pixels: imageSize.width * imageSize.height, pages: pages.length };
    }
    if (format === 'svg') return { kind: 'svg', bare: removeBackground, pages: pages.length };
    if (format === 'pdf' && pdfPlan) {
      const options = compression === 'jpeg' ? { type: IMAGE_MIME.jpeg, quality: encoderQuality('jpeg', pdfQuality / 100, false) } : { type: IMAGE_MIME.png };
      return { kind: 'image', options, pixels: pdfPlan.width * pdfPlan.height, pages: pages.length };
    }
    return null;
  }, [doc, pages.length, raster, imageSize?.width, imageSize?.height, imageFormat, quality, lossless, removeBackground, paper, format, pdfPlan?.width, pdfPlan?.height, compression, pdfQuality]);
  const estimate = useWeightEstimate(doc, firstPage, estimateSpec);
  const sampling = VIDEO.includes(format) && support[format === 'webm' ? 'webm' : 'mp4']?.ok === true;
  const videoSample = useVideoSample(doc, pages, sampling ? { container: format === 'webm' ? 'webm' : 'mp4', resolution: videoResolution, fps, quality: videoQuality } : null);

  if (!doc) return null;

  const rangeError = which === 'range' && !parsed.ok ? t.exporting.rangeIssues[parsed.issue] : null;
  const points = pagePoints(doc);
  const container: VideoContainer = format === 'webm' ? 'webm' : 'mp4';
  const videoReady = support[container];
  const unavailable = (value: Format) =>
    (value === 'mp4' && support.mp4 !== null && !support.mp4.ok) ||
    (value === 'webm' && support.webm !== null && !support.webm.ok) ||
    (value === 'webp' && images !== null && !images.webp);
  const isVideo = VIDEO.includes(format);
  const canStart =
    format === 'noxara' ||
    (pages.length > 0 && !rangeError && !unavailable(format) && !(isVideo && (videoReady === null || !videoReady.ok)) && !(format === 'webp' && images === null));
  const timeline = buildTimeline(doc, pages);
  const moving = MOVING.includes(format);
  const frames = format === 'sprites' ? spriteGrid * spriteGrid : frameCount(timeline.total, format === 'gif' ? gifFps : fps);
  const hasSound = timelineAudioItems(doc, timeline).length > 0;
  const gif = gifSize(doc, gifSide);
  const gifBytes = estimateGifBytes(gif.width, gif.height, frames);
  const selectedPages = pages.map((index) => doc.pages[index]).filter((item) => item !== undefined);
  const hasVideos = selectedPages.some((item) => collectPageVideoIds(item).length > 0);
  const hasAnimation = selectedPages.some((item) => pageIsAnimated(item));
  const backgroundIsImage = selectedPages.some((item) => item.background.type === 'image');

  const start = () => {
    // El diálogo para elegir dónde guardar solo se abre durante el clic: se pide antes que nada.
    const fileChoice = isVideo && toDisk && canWriteToDisk() ? pickVideoFile(doc, container) : null;
    void run(async () => {
      const file = fileChoice ? await fileChoice : null;
      if (fileChoice && !file) {
        toastErrorText(t.exporting.diskCancelled);
        return;
      }
      close();
      if (format === 'noxara') {
        await flushNow();
        await saveEditableFile(meta);
      } else if (raster) {
        await exportImages(doc, {
          format: imageFormat,
          pages,
          size: scale === 'custom' && imageSize ? { width: imageSize.width, height: imageSize.height } : { scale: scale === 'custom' ? 1 : scale },
          quality: quality / 100,
          lossless,
          transparent: removeBackground,
          paper,
        });
      } else if (format === 'svg') {
        await exportSvg(doc, { pages, transparent: removeBackground });
      } else if (format === 'pptx') {
        const { exportPptx } = await import('../office/pptx');
        await exportPptx(doc, pages);
      } else if (format === 'pdf') {
        await exportPdf(doc, { format, pages, resolution, compression, quality: pdfQuality / 100 });
      } else if (isVideo) {
        await exportVideo(doc, { container, pages, resolution: videoResolution, fps, quality: videoQuality, file });
      } else if (format === 'sprites') {
        await exportSpriteSheet(doc, { pages, grid: spriteGrid, transparent: removeBackground });
      } else {
        await exportGif(doc, { pages, side: gifSide, fps: gifFps, loop: gifLoop, transparent: removeBackground });
      }
    });
  };

  const formatNote = (value: Format): string | null => {
    if (value === 'mp4' || value === 'webm') {
      const result = support[value];
      if (result && !result.ok) return result.reason === 'no-webcodecs' ? t.exporting.noWebCodecs : value === 'mp4' ? t.exporting.noH264 : t.exporting.noWebm;
      if (result === null && value === format) return t.exporting.checking;
    }
    if (value === 'webp' && images && !images.webp) return t.exporting.noWebp;
    return value === format ? (t.exporting.formatHints[value] ?? null) : null;
  };

  const weightLine = (() => {
    if (format === 'noxara' || pages.length === 0) return null;
    if (isVideo) {
      const audio = hasSound && Boolean(videoReady?.ok && videoReady.audio);
      if (videoSample.pending || videoReady === null) return t.exporting.estimating;
      // Si la muestra no se pudo hacer, queda el máximo por bitrate, dicho como tal.
      if (videoSample.bytes === null) return t.exporting.weightAtMost(formatBytes(estimateMp4Bytes(timeline.total, bitrate, audio)));
      return t.exporting.weight(formatBytes(videoEstimateTotal(videoSample.bytes, timeline.total, audio)));
    }
    if (format === 'gif') return t.exporting.weight(formatBytes(gifBytes));
    if (format === 'sprites' || format === 'pptx') return null;
    if (estimate.pending) return t.exporting.estimating;
    if (estimate.failed || estimate.bytes === null) return t.exporting.estimateFailed;
    return t.exporting.weight(formatBytes(estimate.bytes + (format === 'pdf' ? PDF_PAGE_OVERHEAD * pages.length : 0)));
  })();

  return (
    <Dialog
      title={t.exporting.title}
      onClose={close}
      wide
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
          {weightLine && (
            <p className="min-w-0 flex-1 text-xs text-muted" aria-hidden>
              {t.exporting.footSummary(t.exporting.formats[format] ?? format, weightLine)}
            </p>
          )}
          <Button variant="primary" disabled={!canStart || busy} onClick={start} data-autofocus data-exportar-boton="">
            {busy ? t.exporting.working : t.exporting.start}
          </Button>
        </div>
      }
    >
      <div className="grid gap-4" data-exportar="">
        <fieldset className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <legend className="mb-1 pr-2 text-xs font-semibold tracking-wide text-soft uppercase">{t.exporting.format}</legend>
          {FORMAT_GROUPS.map((group) => (
            <div key={group.id} className="min-w-0" role="group" aria-label={t.exporting.formatGroups[group.id]}>
              <p className="text-xs text-muted" aria-hidden>
                {t.exporting.formatGroups[group.id]}
              </p>
              {group.formats.map((value) => {
                const note = formatNote(value);
                return (
                  <Choice key={value} name={`${ids}-formato`} value={value} checked={format === value} disabled={unavailable(value)} onChange={() => setFormat(value)}>
                    <span className={unavailable(value) ? 'block font-medium text-disabled' : 'block font-medium'}>
                      {t.exporting.formats[value]}
                      {unavailable(value) && <span className="ml-2 border border-dashed border-line px-1 text-xs font-normal">{t.exporting.unavailable}</span>}
                    </span>
                    {note && (
                      <span className="block text-xs text-muted" data-formato-nota={value}>
                        {note}
                      </span>
                    )}
                  </Choice>
                );
              })}
            </div>
          ))}
        </fieldset>

        {format !== 'noxara' && (
          <Group legend={t.exporting.pages}>
            <Choice name={`${ids}-paginas`} value="current" checked={which === 'current'} onChange={() => setWhich('current')}>
              {t.exporting.pagesCurrent(currentIndex + 1)}
            </Choice>
            <Choice name={`${ids}-paginas`} value="all" checked={which === 'all'} onChange={() => setWhich('all')}>
              {t.exporting.pagesAll(total)}
            </Choice>
            <Choice name={`${ids}-paginas`} value="range" checked={which === 'range'} onChange={() => setWhich('range')}>
              {t.exporting.pagesRange}
            </Choice>
            {which === 'range' && (
              <div className="mt-1 pl-6">
                <label htmlFor={`${ids}-rango`} className="mb-1 block text-xs text-muted">
                  {t.exporting.rangeLabel}
                </label>
                <input
                  id={`${ids}-rango`}
                  value={range}
                  inputMode="numeric"
                  placeholder={t.exporting.rangePlaceholder}
                  aria-invalid={rangeError ? true : undefined}
                  aria-describedby={`${ids}-rango-nota`}
                  className="min-h-10 w-full max-w-60 border border-control bg-field px-3 text-sm text-content placeholder:text-muted aria-[invalid=true]:border-soft"
                  onChange={(event) => setRange(event.target.value)}
                />
                <p id={`${ids}-rango-nota`} className="mt-1 text-xs text-soft" data-rango-nota="">
                  {rangeError ?? t.exporting.selected(pages.length)}
                </p>
              </div>
            )}
          </Group>
        )}

        {raster && (
          <>
            <Group legend={t.exporting.size}>
              <div className="grid sm:grid-cols-2 sm:gap-x-6">
                {IMAGE_SCALES.map((value) => (
                  <Choice key={value} name={`${ids}-escala`} value={String(value)} checked={scale === value} onChange={() => setScale(value)}>
                    {t.exporting.sizes[value]}
                  </Choice>
                ))}
                <Choice name={`${ids}-escala`} value="custom" checked={scale === 'custom'} onChange={() => setScale('custom')}>
                  {t.exporting.sizeCustom}
                </Choice>
              </div>
              {scale === 'custom' && <CustomSize doc={doc} width={custom.width} height={custom.height} keepRatio={custom.keepRatio} onChange={setCustom} />}
            </Group>
            {hasQuality(imageFormat, lossless) && (
              <Group legend={t.exporting.quality}>
                <QualitySlider value={quality} onChange={setQuality} />
              </Group>
            )}
            {format === 'webp' && (
              <Check
                label={t.exporting.lossless}
                checked={lossless && images?.webpLossless === true}
                disabled={images !== null && !images.webpLossless}
                hint={images !== null && !images.webpLossless ? t.exporting.noLossless : undefined}
                onChange={setLossless}
                marker="sin-perdida"
              />
            )}
            <Group legend={t.exporting.background}>
              <Check
                label={t.exporting.removeBackground}
                checked={removeBackground}
                onChange={setRemoveBackground}
                marker="quitar-fondo"
                hint={removeBackground ? `${format === 'jpeg' ? t.exporting.removeHintJpeg : t.exporting.removeHintTransparent}${backgroundIsImage ? ` ${t.exporting.removeHintImage}` : ''}` : undefined}
              />
              {format === 'jpeg' && (
                <div className="flex items-center gap-3 py-1 pl-6">
                  <input
                    id={`${ids}-papel`}
                    type="color"
                    value={paper}
                    onChange={(event) => setPaper(event.target.value.toUpperCase())}
                    aria-describedby={`${ids}-papel-nota`}
                    className="h-9 w-12 flex-none cursor-pointer border border-control bg-field"
                    data-papel=""
                  />
                  <div className="min-w-0 text-sm">
                    <label htmlFor={`${ids}-papel`}>{t.exporting.paperColor}</label>
                    <p id={`${ids}-papel-nota`} className="text-xs text-muted">
                      {t.exporting.paperHint}
                    </p>
                  </div>
                </div>
              )}
            </Group>
          </>
        )}

        {format === 'svg' && (
          <>
            <Group legend={t.exporting.background}>
              <Check
                label={t.exporting.removeBackground}
                checked={removeBackground}
                onChange={setRemoveBackground}
                marker="quitar-fondo"
                hint={removeBackground ? `${t.exporting.removeHintTransparent}${backgroundIsImage ? ` ${t.exporting.removeHintImage}` : ''}` : undefined}
              />
            </Group>
            <ul className="grid list-disc gap-1 pl-5 text-xs text-muted" data-svg-notas="">
              {t.exporting.svgNotes.map((note) => (
                <li key={note}>{note}</li>
              ))}
              {blockedFonts.length > 0 && (
                <li className="text-soft" data-svg-fuente-bloqueada="">
                  {t.exporting.svgFontBlocked(blockedFonts.join(', '))}
                </li>
              )}
            </ul>
          </>
        )}

        {format === 'pdf' && (
          <>
            <Group legend={t.exporting.resolution}>
              {PDF_RESOLUTIONS.map((value) => (
                <Choice key={value} name={`${ids}-ppp`} value={String(value)} checked={resolution === value} onChange={() => setResolution(value)}>
                  {t.exporting.resolutions[value]}
                </Choice>
              ))}
            </Group>
            <Group legend={t.exporting.compression}>
              <Choice name={`${ids}-compresion`} value="jpeg" checked={compression === 'jpeg'} onChange={() => setCompression('jpeg')}>
                {t.exporting.compressionJpeg}
              </Choice>
              {compression === 'jpeg' && (
                <div className="pl-6">
                  <QualitySlider value={pdfQuality} onChange={setPdfQuality} label={`${t.exporting.pdfQuality}: ${pdfQuality} %`} />
                </div>
              )}
              <Choice name={`${ids}-compresion`} value="lossless" checked={compression === 'lossless'} onChange={() => setCompression('lossless')}>
                {t.exporting.compressionLossless}
              </Choice>
            </Group>
          </>
        )}

        {isVideo && (
          <>
            <Group legend={t.exporting.resolutionVideo}>
              {VIDEO_RESOLUTIONS.map((value) => (
                <Choice key={value} name={`${ids}-resolucion`} value={value} checked={videoResolution === value} onChange={() => setVideoResolution(value)}>
                  {t.exporting.videoResolutions[value]}
                </Choice>
              ))}
            </Group>
            <Group legend={t.exporting.fps}>
              <div className="flex flex-wrap gap-x-4">
                {VIDEO_FPS.map((value) => (
                  <Choice key={value} name={`${ids}-fps`} value={String(value)} checked={fps === value} onChange={() => setFps(value)}>
                    {t.exporting.fpsValue(value)}
                  </Choice>
                ))}
              </div>
            </Group>
            <Group legend={t.exporting.quality}>
              {VIDEO_QUALITIES.map((value) => (
                <Choice key={value} name={`${ids}-calidad`} value={value} checked={videoQuality === value} onChange={() => setVideoQuality(value)}>
                  {t.exporting.qualities[value]}
                </Choice>
              ))}
            </Group>
            {canWriteToDisk() && <Check label={t.exporting.diskWrite} hint={t.exporting.diskHint} checked={toDisk} onChange={setToDisk} marker="a-disco" />}
          </>
        )}

        {format === 'gif' && (
          <>
            <Group legend={t.exporting.gifSize}>
              {GIF_SIDES.map((value) => (
                <Choice key={value} name={`${ids}-lado`} value={String(value)} checked={gifSide === value} onChange={() => setGifSide(value)}>
                  {t.exporting.gifSizes(value)}
                </Choice>
              ))}
            </Group>
            <Group legend={t.exporting.fps}>
              <div className="flex flex-wrap gap-x-4">
                {GIF_FPS.map((value) => (
                  <Choice key={value} name={`${ids}-gif-fps`} value={String(value)} checked={gifFps === value} onChange={() => setGifFps(value)}>
                    {t.exporting.fpsValue(value)}
                  </Choice>
                ))}
              </div>
            </Group>
            <div className="grid border-t border-line pt-3">
              <Check label={t.exporting.gifLoop} checked={gifLoop} onChange={setGifLoop} marker="gif-bucle" />
              <Check
                label={t.exporting.gifTransparent}
                checked={removeBackground}
                onChange={setRemoveBackground}
                marker="quitar-fondo"
                hint={removeBackground ? t.exporting.gifTransparentHint : undefined}
              />
            </div>
          </>
        )}

        {format === 'sprites' && (
          <>
            <Group legend={t.exporting.spriteGrid}>
              <div className="flex flex-wrap gap-x-4">
                {SPRITE_GRIDS.map((value) => (
                  <Choice key={value} name={`${ids}-sprites`} value={String(value)} checked={spriteGrid === value} onChange={() => setSpriteGrid(value)}>
                    {t.exporting.spriteGrids(value)}
                  </Choice>
                ))}
              </div>
            </Group>
            <div className="grid border-t border-line pt-3">
              <Check label={t.exporting.gifTransparent} checked={removeBackground} onChange={setRemoveBackground} marker="quitar-fondo" />
            </div>
          </>
        )}

        {format !== 'noxara' && (
          <div className="grid gap-1 text-xs text-muted" data-medidas="">
            {isVideo && <p>{t.exporting.pixels(formatInt(size.width), formatInt(size.height))}</p>}
            {format === 'gif' && <p>{t.exporting.pixels(formatInt(gif.width), formatInt(gif.height))}</p>}
            {format === 'sprites' && <p data-sprites="">{t.exporting.spriteSummary(formatInt(SPRITE_SHEET_SIDE), spriteGrid, formatInt(spriteCell(doc, spriteGrid).side))}</p>}
            {raster && imageSize && <p>{t.exporting.pixels(formatInt(imageSize.width), formatInt(imageSize.height))}</p>}
            {format === 'svg' && <p>{t.exporting.pixels(formatInt(doc.width), formatInt(doc.height))}</p>}
            {format === 'pdf' && pdfPlan && <p>{t.exporting.pixels(formatInt(pdfPlan.width), formatInt(pdfPlan.height))}</p>}
            {format === 'pdf' && <p>{t.exporting.pagePoints(formatDecimal(points.width), formatDecimal(points.height))}</p>}
            {((raster && imageSize?.capped) || (format === 'pdf' && pdfPlan?.capped) || (isVideo && size.capped)) && <p className="text-soft">{t.exporting.capped}</p>}
            {raster && imageSize?.stretched && <p className="text-soft">{t.exporting.stretched}</p>}
            {format === 'pdf' && <p>{t.exporting.rasterNote}</p>}
            {moving && pages.length > 0 && <p data-duracion-video="">{t.exporting.videoSummary(formatTime(timeline.total), frames)}</p>}
            {isVideo && videoReady?.ok && <p data-codec="">{t.exporting.videoCodec(t.exporting.codecNames[videoReady.video] ?? videoReady.video)}</p>}
            {weightLine && <p data-peso="">{weightLine}</p>}
            {isVideo && (
              <p data-audio-nota="">
                {!hasSound
                  ? t.exporting.noAudio
                  : videoReady?.ok && !videoReady.audio
                    ? t.exporting.noAudioCodec
                    : videoReady?.ok && videoReady.audio === 'opus'
                      ? videoReady.container === 'mp4'
                        ? t.exporting.withAudioOpusMp4
                        : t.exporting.withAudioOpus
                      : t.exporting.withAudio}
              </p>
            )}
            {isVideo && <p>{t.exporting.noTransparencyVideo}</p>}
            {format === 'gif' && gifBytes > GIF_HEAVY_BYTES && <p className="text-soft" data-gif-pesado="">{t.exporting.gifHeavy}</p>}
            {format === 'gif' && <p>{t.exporting.gifNoAudio}</p>}
            {(raster || format === 'pdf' || format === 'svg') && (hasAnimation || hasVideos) && <p>{t.exporting.stillNote}</p>}
          </div>
        )}

      </div>
    </Dialog>
  );
}
