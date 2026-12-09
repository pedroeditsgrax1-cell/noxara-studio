// Pantalla de bienvenida (versión 1.2.2): entrar con Google o como invitado.
// Se muestra antes de la app, cuando no hay sesión. Al elegir, la app arranca de nuevo con la base
// de esa sesión (ver main.tsx).
import { useEffect, useState } from 'react';
import { BrandLogo } from '../features/themes/BrandLogo';
import { deleteDatabase } from '../storage/db';
import { Button } from '../ui/Button';
import { GoogleButton } from './GoogleButton';
import { canSignInFromDesktop, isCancelled, prepareGoogle, signInFromDesktop, signInWithGoogle } from './google';
import { GUEST_DB, baseOwner, saveGoogleSession, startGuestSession, type Profile } from './session';
import { isDesktopApp } from '../config/links';

const COPY = {
  title: 'Bienvenido a NOXARA STUDIO',
  lead: 'Elige cómo quieres entrar.',
  googleTitle: 'Con tu cuenta de Google',
  googleBody: 'Tus proyectos se guardan en esta computadora, separados por cuenta. Google revisa tu contraseña: Noxara nunca la ve.',
  legacy: '¿Ya tenías proyectos en Noxara? Entra con Google y aparecerán en tu cuenta.',
  guestTitle: 'Como invitado',
  guestBody: 'Para probar un rato. Todo lo que hagas se borra al cerrar Noxara.',
  guest: 'Entrar como invitado',
  googleButton: 'Continuar con Google',
  waitingWeb: 'Elige tu cuenta en la ventana de Google…',
  waitingDesktop: 'Termina de iniciar sesión en el navegador que se abrió…',
  loadError: 'No se pudo cargar el inicio de sesión de Google. Revisa tu conexión a internet o entra como invitado.',
  signInError: 'No se pudo iniciar sesión con Google. Vuelve a intentarlo.',
  desktopOutdated: 'Esta versión de la app de escritorio no puede iniciar sesión. Instala la versión más reciente desde Configuración.',
};

function finish(profile: Profile): void {
  saveGoogleSession(profile);
  window.location.replace('/');
}

export function WelcomeScreen() {
  const [error, setError] = useState<string | null>(null);
  const [googleReady, setGoogleReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const desktop = isDesktopApp();
  const hasOldProjects = baseOwner() === null;

  useEffect(() => {
    // La sesión de invitado anterior terminó: lo que dejó se borra.
    void deleteDatabase(GUEST_DB).catch(() => undefined);
    if (desktop) return;
    prepareGoogle()
      .then(() => setGoogleReady(true))
      .catch(() => setError(COPY.loadError));
  }, [desktop]);

  // La ventana de Google se abre en el mismo clic (si no, el navegador la bloquea).
  const webSignIn = () => {
    setError(null);
    setBusy(true);
    signInWithGoogle()
      .then(finish)
      .catch((reason: unknown) => {
        setBusy(false);
        if (!isCancelled(reason)) setError(COPY.signInError);
      });
  };

  const desktopSignIn = async () => {
    if (!canSignInFromDesktop()) {
      setError(COPY.desktopOutdated);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      finish(await signInFromDesktop());
    } catch {
      setError(COPY.signInError);
      setBusy(false);
    }
  };

  const enterAsGuest = async () => {
    setBusy(true);
    await deleteDatabase(GUEST_DB).catch(() => undefined);
    startGuestSession();
    window.location.replace('/');
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-ground px-4 py-10 text-content">
      <div className="w-full max-w-[440px]">
        <BrandLogo className="mx-auto h-auto w-56" />
        <h1 className="mt-8 text-center text-2xl font-semibold">{COPY.title}</h1>
        <p className="mt-2 text-center text-sm text-muted">{COPY.lead}</p>

        <section className="mt-8 border border-line bg-raised p-6" aria-labelledby="entrar-google">
          <h2 id="entrar-google" className="text-base font-semibold">
            {COPY.googleTitle}
          </h2>
          <p className="mt-1 text-sm text-muted">{COPY.googleBody}</p>
          <div className="mt-5 flex min-h-11 justify-center">
            {desktop ? (
              <GoogleButton label={busy ? COPY.waitingDesktop : COPY.googleButton} disabled={busy} onClick={() => void desktopSignIn()} />
            ) : (
              <GoogleButton label={busy ? COPY.waitingWeb : COPY.googleButton} disabled={busy || !googleReady} onClick={webSignIn} />
            )}
          </div>
          {hasOldProjects && <p className="mt-4 text-xs text-soft">{COPY.legacy}</p>}
        </section>

        <section className="mt-4 border border-line p-6" aria-labelledby="entrar-invitado">
          <h2 id="entrar-invitado" className="text-base font-semibold">
            {COPY.guestTitle}
          </h2>
          <p className="mt-1 text-sm text-muted">{COPY.guestBody}</p>
          <Button className="mt-5 w-full" disabled={busy} onClick={() => void enterAsGuest()}>
            {COPY.guest}
          </Button>
        </section>

        {error && (
          <p role="alert" className="mt-4 text-center text-sm text-soft">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
