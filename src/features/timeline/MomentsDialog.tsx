// Momentos recomendados (mejora, bloque 7): analiza un clip de video en el equipo y propone los
// mejores tramos para un video corto, con su puntuación y el porqué. Un clic crea un borrador en una
// página nueva; lo de antes no cambia.
import { Crosshair, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatTime } from '../../core/animation/timeline';
import { MOMENT_TARGETS, planMoments, type MomentFeatures, type MomentPlan, type MomentTarget } from '../../core/video/moments';
import { speedOf } from '../../core/video/clip-media';
import { clipStart } from '../../core/video/tracks';
import { t } from '../../i18n/es-MX';
import { seekTo, useAnimation } from '../../state/animation';
import { createMomentsDraft, pageVideos } from '../../state/editor/pro';
import { currentPage, useEditor } from '../../state/editor/store';
import { errorMessage } from '../../state/toasts';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { SmallSelect } from '../editor/panels/fields';
import { measureVideo } from './moments-analyze';

export default function MomentsDialog() {
  const page = useEditor((state) => currentPage(state));
  const readOnly = useEditor((state) => state.readOnly);
  const videos = page ? pageVideos(page) : [];
  const [videoId, setVideoId] = useState(videos[0]?.id ?? '');
  const [target, setTarget] = useState<MomentTarget>(30);
  const [progress, setProgress] = useState<number | null>(null);
  const [features, setFeatures] = useState<{ id: string; data: MomentFeatures } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const close = () => {
    abort.current?.abort();
    useAnimation.setState({ moments: false });
  };
  const video = videos.find((item) => item.id === videoId) ?? videos[0];
  const plan: MomentPlan | null = features && video && features.id === video.id ? planMoments(features.data, target) : null;

  const analyze = async () => {
    if (!page || !video) return;
    setError(null);
    const controller = new AbortController();
    abort.current = controller;
    setProgress(0);
    try {
      const data = await measureVideo(page, video, setProgress, controller.signal);
      setFeatures({ id: video.id, data });
    } catch (problem) {
      if (!controller.signal.aborted) setError(errorMessage(problem));
    } finally {
      abort.current = null;
      setProgress(null);
    }
  };

  /** Ms del archivo → ms de la página. */
  const toPage = (fileMs: number) => (video ? clipStart(video) + (fileMs - video.trimStart) / speedOf(video) : 0);

  return (
    <Dialog wide title={t.pro.momentsTitle} onClose={close}>
      <div className="grid gap-3 text-sm" data-momentos="">
        <p className="text-soft">{t.pro.momentsIntro}</p>
        {videos.length === 0 ? (
          <p role="alert" className="text-soft">
            {t.errors['moments-no-video']}
          </p>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
              <SmallSelect label={t.pro.momentsClip} value={video?.id ?? ''} disabled={progress !== null} options={videos.map((item) => ({ value: item.id, label: `${item.name} · ${formatTime(item.trimEnd - item.trimStart)}` }))} onChange={setVideoId} />
              <SmallSelect label={t.pro.momentsTarget} value={String(target)} options={MOMENT_TARGETS.map((value) => ({ value: String(value), label: t.pro.momentsTargets(value) }))} onChange={(value) => setTarget(Number(value) as MomentTarget)} />
              {progress === null ? (
                <Button variant="primary" onClick={() => void analyze()} data-analizar-momentos="">
                  <Sparkles size={15} aria-hidden />
                  {t.pro.analyze}
                </Button>
              ) : (
                <Button onClick={() => abort.current?.abort()}>
                  <X size={15} aria-hidden />
                  {t.pro.cancel}
                </Button>
              )}
            </div>
            {progress !== null && (
              <div role="status" className="grid gap-1">
                <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label={t.pro.momentsTitle} className="h-1.5 w-full bg-line">
                  <div className="h-full bg-highlight" style={{ width: `${Math.max(1, progress * 100)}%` }} />
                </div>
                <p className="text-xs tabular-nums">{t.pro.analyzing(Math.round(progress * 100))}</p>
              </div>
            )}
            {error && (
              <p role="alert" className="text-soft">
                {error}
              </p>
            )}
            {plan && (
              <section aria-label={t.pro.momentsTitle} className="grid gap-2" data-plan-momentos={plan.moments.length}>
                {plan.moments.length === 0 ? (
                  <p>{t.pro.momentsNone}</p>
                ) : (
                  <>
                    <p className="font-semibold">
                      {t.pro.momentsScore(plan.score)} · {t.pro.momentsTotal(formatTime(plan.total), plan.moments.length)}
                    </p>
                    <ol className="grid max-h-[40vh] gap-2 overflow-y-auto pr-1">
                      {plan.moments.map((moment, index) => (
                        <li key={`${moment.start}-${index}`} className="grid gap-1 border border-line p-2" data-momento={index} data-momento-inicio={moment.start}>
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-medium tabular-nums">
                              {index + 1}. {t.pro.momentAt(formatTime(moment.start), formatTime(moment.end))} · {t.pro.momentsScore(moment.score)}
                            </p>
                            <button
                              type="button"
                              className="panel-icon"
                              aria-label={t.pro.watch(formatTime(moment.start))}
                              title={t.pro.watch(formatTime(moment.start))}
                              onClick={() => {
                                useAnimation.setState({ moments: false });
                                seekTo(Math.max(0, toPage(moment.start)));
                              }}
                            >
                              <Crosshair size={15} aria-hidden />
                            </button>
                          </div>
                          <ul className="flex flex-wrap gap-1" aria-label={t.pro.momentsScore(moment.score)}>
                            {moment.reasons.map((reason) => (
                              <li key={reason} className="chip">
                                {t.pro.reasons[reason]}
                              </li>
                            ))}
                          </ul>
                          {moment.phrase && <p className="text-xs text-soft">«{moment.phrase}»</p>}
                        </li>
                      ))}
                    </ol>
                    <p className="text-xs text-muted">{t.pro.momentsVoiceNote}</p>
                    <Button
                      variant="primary"
                      disabled={readOnly || !video}
                      onClick={() => {
                        if (!video) return;
                        createMomentsDraft(video.id, plan.moments, target);
                        useAnimation.setState({ moments: false });
                      }}
                      data-crear-borrador=""
                    >
                      {t.pro.createDraft}
                    </Button>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
