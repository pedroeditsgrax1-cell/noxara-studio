// La puerta de la familia (ver src/familia/puerta.ts). Vercel la corre antes de
// mandar cualquier página o archivo de la web. La clave vive solo en Vercel:
// Settings → Environment Variables → NOXARA_CLAVE_FAMILIAR. Sin esa variable, la web sigue abierta.
import { puertaFamiliar } from './src/familia/puerta';

declare const process: { env: Record<string, string | undefined> };

export const config = {
  // Todo menos las funciones de /api (la de pedidos tiene su propia llave y la usa la app de Windows).
  matcher: ['/((?!api/).*)'],
};

export default function middleware(request: Request): Promise<Response | undefined> {
  return puertaFamiliar(request, process.env.NOXARA_CLAVE_FAMILIAR?.trim() || undefined);
}
