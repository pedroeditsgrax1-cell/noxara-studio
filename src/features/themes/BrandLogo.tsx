// Logo de la marca en la interfaz. Desde la mejora (bloque 3) es el SVG propio en todos los
// temas: el símbolo y STUDIO toman los colores del tema y NOXARA el color del texto.
import { NoxaraLogo } from '../../brand/Marks';
import { t } from '../../i18n/es-MX';
import { cn } from '../../ui/cn';

export function BrandLogo({ className }: { className?: string }) {
  return <NoxaraLogo label={t.brand.name} className={cn('brand-logo', className)} />;
}
