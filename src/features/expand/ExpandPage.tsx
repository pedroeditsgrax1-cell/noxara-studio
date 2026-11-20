// «Expandir imagen» como herramienta propia (apartado de IA, biblioteca): una imagen de la
// biblioteca o un archivo. «Guardar en la biblioteca» guarda el resultado como imagen nueva.
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { useExpand } from '../../state/expand/store';
import { toastError, toastSuccess } from '../../state/toasts';
import { PageBody, PageHeader } from '../../ui/Bits';
import { Button, ButtonLink } from '../../ui/Button';
import { usePageTitle } from '../../ui/hooks';
import { ImagePicker } from '../ai/ImagePicker';
import { designFromAsset } from '../library/actions';
import { closeExpand, openExpandAsset, openExpandFile, saveExpanded } from './actions';
import { ExpandFields } from './ExpandFields';
import { ExpandView } from './ExpandView';

export function ExpandPage() {
  usePageTitle(t.expand.title);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const status = useExpand((state) => state.status);
  const busy = useExpand((state) => state.phase === 'processing');
  const assetParam = params.get('recurso');

  useEffect(() => {
    if (assetParam) void openExpandAsset(assetParam);
  }, [assetParam]);
  useEffect(() => () => closeExpand(), []);

  const save = async () => {
    try {
      const record = await saveExpanded();
      if (record) toastSuccess(t.expand.saved, { label: t.upscale.result.createDesign, run: () => void designFromAsset(record, navigate) });
    } catch (problem) {
      toastError(problem);
    }
  };
  const change = () => {
    closeExpand();
    if (assetParam) navigate(paths.expand, { replace: true });
  };

  return (
    <PageBody>
      <PageHeader
        title={t.expand.title}
        lead={t.expand.lead}
        actions={
          status === 'empty' ? (
            <ButtonLink variant="ghost" to={paths.aiTools}>
              <ArrowLeft size={15} aria-hidden />
              {t.ai.title}
            </ButtonLink>
          ) : (
            <Button onClick={change} disabled={busy} data-expand="cambiar">
              <RefreshCw size={15} aria-hidden />
              {t.upscale.pick.change}
            </Button>
          )
        }
      />
      {status === 'empty' ? (
        <ImagePicker scope="expand" hint={t.upscale.pick.fileHint} chooseLabel={t.expand.pick.choose} onAsset={(id) => void openExpandAsset(id)} onFile={(file) => void openExpandFile(file)} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex h-[62vh] min-h-[340px] flex-col border border-accent">
            <ExpandView />
          </div>
          <aside aria-label={t.expand.title} className="border border-accent bg-tint lg:max-h-[calc(100dvh-140px)] lg:overflow-y-auto">
            <ExpandFields primary={{ label: t.expand.result.save, hint: t.expand.result.saveHint, run: save }} />
          </aside>
        </div>
      )}
    </PageBody>
  );
}
