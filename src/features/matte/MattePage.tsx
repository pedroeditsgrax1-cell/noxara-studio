// «Quitar fondo» como herramienta propia (apartado de IA, biblioteca): una imagen de la biblioteca
// o un archivo. El resultado es un PNG con el fondo transparente que se descarga o se guarda.
import { ArrowLeft, Download, Eye, RefreshCw, X } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { useMatte } from '../../state/matte/store';
import { toastError, toastSuccess } from '../../state/toasts';
import { PageBody, PageHeader } from '../../ui/Bits';
import { Button, ButtonLink } from '../../ui/Button';
import { formatBytes, formatDecimal, formatSize } from '../../ui/format';
import { useObjectUrl, usePageTitle } from '../../ui/hooks';
import { PanelSection } from '../editor/panels/fields';
import { designFromAsset } from '../library/actions';
import { ImagePicker } from '../ai/ImagePicker';
import { closeMatte, downloadCutout, openMatteAsset, openMatteFile, runPageMatte, saveCutout } from './actions';
import { MatteControls } from './MatteControls';

function MatteView() {
  const source = useMatte((state) => state.source);
  const result = useMatte((state) => state.result);
  const showBefore = useMatte((state) => state.showBefore);
  const sourceUrl = useObjectUrl(source?.blob);
  const resultUrl = useObjectUrl(result?.blob);
  const showing = result && !showBefore ? resultUrl : sourceUrl;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-accent px-3 py-2 text-xs">
        <button
          type="button"
          className="panel-action"
          aria-pressed={showBefore}
          disabled={!result}
          data-matte="ver-original"
          onClick={() => useMatte.setState({ showBefore: !showBefore })}
        >
          <Eye size={15} aria-hidden />
          {showBefore ? t.matte.view.after : t.matte.view.before}
        </button>
        {!result && <p className="text-muted">{t.matte.view.empty}</p>}
      </div>
      <div className="checker relative min-h-0 flex-1" role="region" aria-label={t.matte.view.label}>
        {showing && <img src={showing} alt="" decoding="async" data-matte="vista" className="absolute inset-0 size-full object-contain" />}
      </div>
    </div>
  );
}

export function MattePage() {
  usePageTitle(t.matte.title);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const status = useMatte((state) => state.status);
  const source = useMatte((state) => state.source);
  const result = useMatte((state) => state.result);
  const error = useMatte((state) => state.error);
  const busy = useMatte((state) => state.phase === 'processing');
  const assetParam = params.get('recurso');

  useEffect(() => {
    if (assetParam) void openMatteAsset(assetParam);
  }, [assetParam]);
  useEffect(() => () => closeMatte(), []);

  const change = () => {
    closeMatte();
    if (assetParam) navigate(paths.background, { replace: true });
  };
  const save = async () => {
    try {
      const record = await saveCutout();
      if (record) toastSuccess(t.matte.saved, { label: t.upscale.result.createDesign, run: () => void designFromAsset(record, navigate) });
    } catch (problem) {
      toastError(problem);
    }
  };

  return (
    <PageBody>
      <PageHeader
        title={t.matte.title}
        lead={t.matte.lead}
        actions={
          status === 'empty' ? (
            <ButtonLink variant="ghost" to={paths.aiTools}>
              <ArrowLeft size={15} aria-hidden />
              {t.ai.title}
            </ButtonLink>
          ) : (
            <Button onClick={change} disabled={busy} data-matte="cambiar">
              <RefreshCw size={15} aria-hidden />
              {t.upscale.pick.change}
            </Button>
          )
        }
      />
      {status === 'empty' ? (
        <ImagePicker scope="matte" hint={t.matte.pick.hint} chooseLabel={t.matte.pick.choose} onAsset={(id) => void openMatteAsset(id)} onFile={(file) => void openMatteFile(file)} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex h-[62vh] min-h-[340px] flex-col border border-accent">
            <MatteView />
          </div>
          <aside aria-label={t.matte.title} className="border border-accent bg-tint lg:max-h-[calc(100dvh-140px)] lg:overflow-y-auto">
            {status === 'loading' && <p role="status" className="px-3 py-3 text-xs text-soft">{t.upscale.source.loading}</p>}
            {status === 'error' && (
              <p role="alert" className="px-3 py-3 text-xs text-soft" data-matte="error">
                {error}
              </p>
            )}
            {source && (
              <>
                <PanelSection title={t.matte.title}>
                  <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <dt className="text-soft">{t.upscale.source.label}</dt>
                    <dd className="truncate tabular-nums" title={source.name}>
                      {formatSize(source.width, source.height)}
                    </dd>
                  </dl>
                  <MatteControls disabled={false} onRun={() => void runPageMatte()} />
                </PanelSection>
                {result && (
                  <PanelSection title={t.matte.result.title}>
                    <div className="grid gap-2 text-xs" data-matte="resultado">
                      <p className="tabular-nums">{t.matte.result.summary(formatSize(result.width, result.height), formatDecimal(Math.round(result.seconds * 10) / 10))}</p>
                      <p className="text-muted tabular-nums">
                        {t.upscale.result.size(formatBytes(result.blob.size))} · {t.upscale.backend[result.backend]}
                      </p>
                      <p className="text-muted">{t.matte.result.coverage(Math.round(result.coverage * 100))}</p>
                      <p className="text-muted">{t.matte.result.saveHint}</p>
                      <div className="grid grid-cols-2 gap-1">
                        <button type="button" className="panel-action" data-matte="descargar" onClick={downloadCutout}>
                          <Download size={15} aria-hidden />
                          {t.matte.result.download}
                        </button>
                        <button type="button" className="panel-action chip-active" data-matte="guardar" disabled={busy || Boolean(result.savedId)} onClick={() => void save()}>
                          {t.matte.result.save}
                        </button>
                      </div>
                      <button type="button" className="panel-link justify-self-start" disabled={busy} onClick={() => useMatte.setState({ result: null, showBefore: false })}>
                        <X size={13} aria-hidden />
                        {t.matte.result.discard}
                      </button>
                    </div>
                  </PanelSection>
                )}
              </>
            )}
          </aside>
        </div>
      )}
    </PageBody>
  );
}
