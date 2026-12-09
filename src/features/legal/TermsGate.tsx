// Versión 1.2.5: aceptar los términos la primera vez (en cada aparato) y otra vez solo si cambian.
// Lo importante va escrito aquí mismo, en corto, porque casi nadie abre los términos completos.
import { Check, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../ui/Button';

/** Fecha de los términos vigentes. Si cambian, se sube y se vuelve a preguntar. */
export const TERMS_VERSION = '2026-12-09';
const KEY = 'noxara:terminos';
const SITE = 'https://noxara-studio.vercel.app';

export function termsAccepted(): boolean {
  try {
    return localStorage.getItem(KEY) === TERMS_VERSION;
  } catch {
    return false;
  }
}

function accept(): void {
  try {
    localStorage.setItem(KEY, TERMS_VERSION);
  } catch {
    // Sin almacenamiento se vuelve a preguntar la próxima vez.
  }
}

const YES = [
  'Tus diseños, pedidos, fotos y precios se quedan en tu aparato. Noxara no los sube a ningún servidor.',
  'Si entras con Google, solo se usan tu nombre, tu correo y tu foto para separar tus proyectos en este aparato. Noxara nunca ve tu contraseña.',
  'Solo sale de tu aparato lo que tú mandas o conectas: el buzón de sugerencias, tu página de pedidos de Tally, una app de IA o los modelos de IA que aceptes descargar.',
  'Eres responsable de usar imágenes, personajes y fuentes que tengas derecho a usar.',
];

const NO = [
  'Aceptar NO le da permiso a Noxara de usar tus datos para nada más.',
  'Tus datos no se venden, no se comparten y no se usan para anuncios. No hay rastreadores.',
];

export function TermsGate() {
  const [done, setDone] = useState(termsAccepted);
  const [refused, setRefused] = useState(false);
  if (done) return null;
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-scrim/80 p-3 sm:p-6" data-aceptar-terminos="">
      <div role="dialog" aria-modal="true" aria-labelledby="terminos-titulo" className="flex max-h-full w-full max-w-lg flex-col border border-line bg-raised shadow-xl">
        <div className="overflow-y-auto p-5 sm:p-6">
          <h2 id="terminos-titulo" className="flex items-center gap-2 text-lg font-semibold">
            <ShieldCheck size={20} aria-hidden className="text-accent" />
            Antes de empezar
          </h2>
          <p className="mt-2 text-sm text-muted">Para usar NOXARA STUDIO acepta los términos. En corto, esto es lo que aceptas:</p>
          <ul className="mt-4 grid gap-2.5 text-sm">
            {YES.map((line) => (
              <li key={line} className="flex gap-2">
                <Check size={16} aria-hidden className="mt-0.5 flex-none text-accent" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <ul className="mt-4 grid gap-2.5 border-t border-line pt-4 text-sm font-medium">
            {NO.map((line) => (
              <li key={line} className="flex gap-2">
                <X size={16} aria-hidden className="mt-0.5 flex-none" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted">
            Lo demás está en los{' '}
            <a className="underline" href={`${SITE}/condiciones.html`} target="_blank" rel="noreferrer">
              términos completos
            </a>{' '}
            y la{' '}
            <a className="underline" href={`${SITE}/privacidad.html`} target="_blank" rel="noreferrer">
              política de privacidad
            </a>
            . El código es abierto: cualquiera puede revisar que esto se cumple.
          </p>
          {refused && (
            <p role="alert" className="mt-3 border-l-2 border-highlight pl-3 text-sm">
              Sin aceptar no se puede usar Noxara. Si cambias de opinión, toca «Acepto». No se guardó nada tuyo.
            </p>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-line p-3 sm:px-6">
          <Button variant="ghost" onClick={() => setRefused(true)}>
            No acepto
          </Button>
          <Button
            variant="primary"
            autoFocus
            onClick={() => {
              accept();
              setDone(true);
            }}
            data-acepto-terminos=""
          >
            Acepto
          </Button>
        </div>
      </div>
    </div>
  );
}
