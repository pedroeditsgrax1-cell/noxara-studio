// Botón «Continuar con Google» con el estilo de Noxara (versión 1.2.2). El logo de Google es su
// archivo oficial (public/marca/google-g.svg), así no hay colores sueltos en el código.
import { Button } from '../ui/Button';

export function GoogleButton({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <Button className="w-full gap-3" disabled={disabled} onClick={onClick}>
      <img src="/marca/google-g.svg" alt="" width={18} height={18} aria-hidden />
      {label}
    </Button>
  );
}
