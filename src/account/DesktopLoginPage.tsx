// Web: página que abre la app de escritorio para iniciar sesión con Google (versión 1.2.2).
// Al terminar, devuelve el pase de Google a la app en este mismo equipo (127.0.0.1).
import { useEffect, useRef, useState } from 'react';
import { BrandLogo } from '../features/themes/BrandLogo';
import { desktopCallbackUrl, profileFromCredential, renderGoogleButton } from './google';

const COPY = {
  title: 'Iniciar sesión en la app de escritorio',
  lead: 'Elige tu cuenta de Google. Cuando termines, vuelve a NOXARA STUDIO para Windows.',
  done: 'Listo. Ya puedes volver a NOXARA STUDIO.',
  loadError: 'No se pudo cargar el inicio de sesión de Google. Revisa tu conexión a internet.',
  signInError: 'No se pudo iniciar sesión. Vuelve a intentarlo desde la app.',
};

export function DesktopLoginPage({ request }: { request: { port: number; state: string } }) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!buttonRef.current) return;
    renderGoogleButton(buttonRef.current, (credential) => {
      try {
        profileFromCredential(credential);
        setMessage(COPY.done);
        window.location.replace(desktopCallbackUrl(request, credential));
      } catch {
        setMessage(COPY.signInError);
      }
    }).catch(() => setMessage(COPY.loadError));
  }, [request]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-ground px-4 py-10 text-content">
      <div className="w-full max-w-[420px] text-center">
        <BrandLogo className="mx-auto h-auto w-52" />
        <h1 className="mt-8 text-xl font-semibold">{COPY.title}</h1>
        <p className="mt-2 text-sm text-muted">{COPY.lead}</p>
        <div className="mt-6 flex min-h-11 justify-center">
          <div ref={buttonRef} style={{ colorScheme: 'normal' }} />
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
