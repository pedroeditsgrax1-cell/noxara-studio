// Web: página que abre la app de escritorio para iniciar sesión con Google (versión 1.2.2).
// Al terminar, devuelve el permiso de Google a la app en este mismo equipo (127.0.0.1); la app lo
// comprueba con Google antes de usarlo.
import { useEffect, useState } from 'react';
import { BrandLogo } from '../features/themes/BrandLogo';
import { GoogleButton } from './GoogleButton';
import { desktopCallbackUrl, isCancelled, prepareDrive, prepareGoogle, requestDriveAccess, requestGoogleAccess } from './google';

const COPY = {
  title: 'Iniciar sesión en la app de escritorio',
  lead: 'Elige tu cuenta de Google. Cuando termines, vuelve a NOXARA STUDIO para Windows.',
  button: 'Continuar con Google',
  waiting: 'Elige tu cuenta en la ventana de Google…',
  done: 'Listo. Ya puedes volver a NOXARA STUDIO.',
  loadError: 'No se pudo cargar el inicio de sesión de Google. Revisa tu conexión a internet.',
  signInError: 'No se pudo iniciar sesión. Vuelve a intentarlo desde la app.',
  driveTitle: 'Guardar tu copia en Google Drive',
  driveLead: 'Elige tu cuenta y da permiso. Noxara solo podrá ver y cambiar los archivos que ella misma guarde en tu Drive (tus copias), nada más.',
};

export function DesktopLoginPage({ request }: { request: { port: number; state: string; drive?: boolean } }) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    (request.drive ? prepareDrive() : prepareGoogle())
      .then(() => setReady(true))
      .catch(() => setMessage(COPY.loadError));
  }, []);

  const signIn = () => {
    setMessage(null);
    setBusy(true);
    (request.drive ? requestDriveAccess() : requestGoogleAccess())
      .then((token) => {
        setMessage(COPY.done);
        window.location.replace(desktopCallbackUrl(request, token));
      })
      .catch((reason: unknown) => {
        setBusy(false);
        if (!isCancelled(reason)) setMessage(COPY.signInError);
      });
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-ground px-4 py-10 text-content">
      <div className="w-full max-w-[420px] text-center">
        <BrandLogo className="mx-auto h-auto w-52" />
        <h1 className="mt-8 text-xl font-semibold">{request.drive ? COPY.driveTitle : COPY.title}</h1>
        <p className="mt-2 text-sm text-muted">{request.drive ? COPY.driveLead : COPY.lead}</p>
        <div className="mt-6">
          <GoogleButton label={busy ? COPY.waiting : COPY.button} disabled={busy || !ready} onClick={signIn} />
        </div>
        {message && (
          <p role="status" className="mt-5 text-sm text-soft">
            {message}
          </p>
        )}
      </div>
    </main>
  );
}
