// Ruta del editor. El lienzo se carga aparte: Fabric solo se descarga cuando hace falta.
import { lazy, Suspense, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { paths } from '../../app/paths';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { closeSession, openSession, type OpenResult } from '../../state/editor/session';
import { useEditor } from '../../state/editor/store';
import { toastError } from '../../state/toasts';
import { EmptyState, LoadingState, PageBody } from '../../ui/Bits';
import { ButtonLink } from '../../ui/Button';
import { usePageTitle } from '../../ui/hooks';

const EditorWorkspace = lazy(() => import('./EditorWorkspace'));

function Loading() {
  return (
    <div className="app-main h-dvh">
      <PageBody className="pt-10">
        <LoadingState label={t.editor.loading} />
      </PageBody>
    </div>
  );
}

export function EditorPage() {
  const { id = '' } = useParams();
  const status = useData((state) => state.status);
  const meta = useData((state) => state.projects.find((project) => project.id === id));
  const ready = useEditor((state) => state.projectId === id && state.doc !== null);
  const [opened, setOpened] = useState<{ id: string; result: OpenResult } | null>(null);
  usePageTitle(meta?.name ?? t.editor.loading);

  useEffect(() => {
    let current = true;
    openSession(id)
      .then((result) => {
        if (current && result !== 'cancelled') setOpened({ id, result });
      })
      .catch((error: unknown) => {
        if (!current) return;
        setOpened({ id, result: 'missing' });
        toastError(error);
      });
    return () => {
      current = false;
      closeSession(id);
    };
  }, [id]);

  const finished = opened?.id === id;
  if (status === 'loading' || !finished) return <Loading />;

  if (opened.result === 'missing' || !meta) {
    return (
      <div className="app-main h-dvh">
        <PageBody className="pt-10">
          <EmptyState title={t.editor.notFoundTitle} body={t.editor.notFoundBody}>
            <ButtonLink to={paths.projects}>{t.editor.goProjects}</ButtonLink>
          </EmptyState>
        </PageBody>
      </div>
    );
  }

  if (!ready) return <Loading />;

  return (
    <Suspense fallback={<Loading />}>
      <EditorWorkspace key={id} meta={meta} />
    </Suspense>
  );
}
