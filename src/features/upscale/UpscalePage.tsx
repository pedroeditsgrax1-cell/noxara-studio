// «Mejorar y ampliar» como herramienta propia (Herramientas, Inicio o la biblioteca): una imagen
// de la biblioteca o un archivo nuevo. «Aplicar» guarda el resultado en la biblioteca.
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { toastError, toastSuccess } from '../../state/toasts';
import { patchSettings, useUpscale } from '../../state/upscale/store';
import { getAsset } from '../../storage/assets';
import { PageBody, PageHeader } from '../../ui/Bits';
import { Button, ButtonLink } from '../../ui/Button';
import { usePageTitle } from '../../ui/hooks';
import { designFromAsset } from '../library/actions';
import { closeUpscale, openAssetSource } from './actions';
import { saveToLibrary } from './apply-library';
import { SourcePicker } from './SourcePicker';
import { UpscaleFields } from './UpscaleFields';
import { UpscaleView } from './UpscaleView';

export function UpscalePage() {
  usePageTitle(t.upscale.title);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const status = useUpscale((state) => state.status);
  const result = useUpscale((state) => state.result);
  const assetParam = params.get('recurso');

  // Desde el apartado de IA llega con el método ya elegido: `?metodo=ia` (ampliar ×2) o
  // `?metodo=ia&factor=1` (restaurar sin cambiar el tamaño).
  const methodParam = params.get('metodo');
  const factorParam = params.get('factor');
  useEffect(() => {
    if (methodParam !== 'ia') return;
    patchSettings({ method: 'ai', size: { kind: 'multiplier', factor: factorParam === '1' ? 1 : 2 } });
  }, [methodParam, factorParam]);

  // Desde la biblioteca llega con `?recurso=<id>`.
  useEffect(() => {
    if (!assetParam) return;
    void getAsset(assetParam).then((asset) => {
      if (asset) void openAssetSource(asset.id, asset.name);
    });
  }, [assetParam]);

  // Al salir se para todo y se sueltan los Workers.
  useEffect(() => () => closeUpscale(), []);

  const apply = async () => {
    const { source, result: current } = useUpscale.getState();
    if (!source || !current || current.savedId) return;
    try {
      const record = await saveToLibrary(source, current);
      useUpscale.setState({ result: { ...current, savedId: record.id }, notice: t.upscale.result.appliedLibrary });
      toastSuccess(t.upscale.result.appliedLibrary, { label: t.upscale.result.createDesign, run: () => void designFromAsset(record, navigate) });
    } catch (error) {
      toastError(error);
    }
  };

  const change = () => {
    closeUpscale();
    useUpscale.setState({ notice: null });
    if (assetParam) navigate(paths.upscale, { replace: true });
  };

  return (
    <PageBody>
      <PageHeader
        title={t.upscale.title}
        lead={t.upscale.lead}
        actions={
          status === 'empty' ? (
            <ButtonLink variant="ghost" to={paths.tools}>
              <ArrowLeft size={15} aria-hidden />
              {t.tools.title}
            </ButtonLink>
          ) : (
            <Button onClick={change} data-upscale="cambiar">
              <RefreshCw size={15} aria-hidden />
              {t.upscale.pick.change}
            </Button>
          )
        }
      />
      {status === 'empty' ? (
        <SourcePicker />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex h-[62vh] min-h-[340px] flex-col border border-accent">
            <UpscaleView />
          </div>
          <aside aria-label={t.upscale.title} className="border border-accent bg-tint lg:max-h-[calc(100dvh-140px)] lg:overflow-y-auto">
            <UpscaleFields onApply={apply} applyHint={result?.savedId ? t.upscale.result.appliedLibrary : t.upscale.result.applyHintLibrary} />
          </aside>
        </div>
      )}
    </PageBody>
  );
}
