import { t } from '../i18n/es-MX';
import { LoadingState, NoxaraMark, PageBody } from '../ui/Bits';
import { Button, ButtonLink } from '../ui/Button';
import { usePageTitle } from '../ui/hooks';
import { paths } from './paths';

export function NotFoundPage() {
  usePageTitle(t.notFound.title);
  return (
    <PageBody className="pt-16">
      <h1 className="text-3xl font-semibold tracking-tight">{t.notFound.title}</h1>
      <p className="mt-2 text-sm text-muted">{t.notFound.body}</p>
      <ButtonLink variant="primary" to={paths.home} className="mt-6">
        {t.notFound.action}
      </ButtonLink>
    </PageBody>
  );
}

/** Mientras se descarga una pantalla que se carga aparte (por ejemplo, «Mejorar y ampliar»). */
export function RouteLoading() {
  return (
    <PageBody className="pt-16">
      <LoadingState label={t.common.loading} />
    </PageBody>
  );
}

/** Si una pantalla falla, se explica sin detalles técnicos. */
export function CrashScreen() {
  return (
    <div className="flex h-dvh flex-col items-start justify-center gap-4 px-6 sm:px-16" role="alert">
      <NoxaraMark size={56} />
      <h1 className="text-3xl font-semibold tracking-tight">{t.crash.title}</h1>
      <p className="max-w-md text-sm text-muted">{t.crash.body}</p>
      <Button variant="primary" onClick={() => window.location.reload()}>
        {t.crash.action}
      </Button>
    </div>
  );
}
