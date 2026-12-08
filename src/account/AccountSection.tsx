// Configuración y barra superior: quién está usando Noxara (versión 1.2.2).
import { LogIn, LogOut, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { paths } from '../app/paths';
import { googleConfigured } from '../config/google';
import { SectionLabel } from '../ui/Bits';
import { Button } from '../ui/Button';
import { forgetGoogleChoice } from './google';
import { clearSession, readSession, type Session } from './session';

const COPY = {
  title: 'Cuenta',
  guest: 'Invitado',
  guestBody: 'Estás como invitado: todo lo que hagas se borra al cerrar Noxara. Guarda como .noxara lo que quieras conservar.',
  googleBody: 'Tus proyectos se guardan en esta computadora, en el espacio de esta cuenta.',
  signOut: 'Cerrar sesión',
  signIn: 'Entrar con Google',
  banner: 'Modo invitado: lo que hagas se borra al cerrar Noxara.',
  account: 'Tu cuenta',
};

export function leaveSession(): void {
  clearSession();
  forgetGoogleChoice();
  window.location.replace('/');
}

function Avatar({ session, size = 40 }: { session: Session; size?: number }) {
  if (session.kind === 'google' && session.picture) {
    return <img src={session.picture} alt="" width={size} height={size} referrerPolicy="no-referrer" className="flex-none rounded-full" />;
  }
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className="flex flex-none items-center justify-center rounded-full bg-accent text-sm font-semibold text-on-accent"
    >
      {session.kind === 'google' ? (session.name.trim()[0] ?? '?').toUpperCase() : <UserRound size={size * 0.5} />}
    </span>
  );
}

export function AccountSection() {
  const session = readSession();
  if (!googleConfigured() || !session) return null;
  return (
    <section id="cuenta" className="flex flex-col gap-4">
      <SectionLabel>{COPY.title}</SectionLabel>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar session={session} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{session.kind === 'google' ? session.name : COPY.guest}</p>
          {session.kind === 'google' && <p className="truncate text-xs text-muted">{session.email}</p>}
        </div>
        {session.kind === 'google' ? (
          <Button onClick={leaveSession}>
            <LogOut size={16} aria-hidden />
            {COPY.signOut}
          </Button>
        ) : (
          <Button variant="primary" onClick={leaveSession}>
            <LogIn size={16} aria-hidden />
            {COPY.signIn}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted">{session.kind === 'google' ? COPY.googleBody : COPY.guestBody}</p>
    </section>
  );
}

/** Botón redondo con la foto (o la inicial) que lleva a Configuración → Cuenta. */
export function AccountChip() {
  const session = readSession();
  if (!googleConfigured() || !session) return null;
  const label = session.kind === 'google' ? `${COPY.account}: ${session.email}` : COPY.guest;
  return (
    <Link to={`${paths.settings}#cuenta`} aria-label={label} title={label} className="flex-none">
      <Avatar session={session} size={32} />
    </Link>
  );
}

/** Aviso fijo bajo la barra superior mientras se usa Noxara como invitado. */
export function GuestBanner() {
  const session = readSession();
  if (!googleConfigured() || session?.kind !== 'guest') return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-line bg-tint px-4 py-2 text-sm md:px-6">
      <p className="flex-1">{COPY.banner}</p>
      <Button variant="primary" className="min-h-8! px-3!" onClick={leaveSession}>
        <LogIn size={16} aria-hidden />
        {COPY.signIn}
      </Button>
    </div>
  );
}
