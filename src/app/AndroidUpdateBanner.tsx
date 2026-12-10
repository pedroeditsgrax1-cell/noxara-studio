// Versión 1.2.4: en la app de Android, si hace falta una APK nueva (cambió el cascarón nativo),
// un aviso con el botón para descargarla. Todo lo demás se actualiza solo.
import { Download, X } from 'lucide-react';
import { useState } from 'react';
import { ANDROID_APK_URL, androidUpdateNeeded } from '../config/android';
import { isAndroidApp } from '../config/links';
import { Button, IconButton } from '../ui/Button';

let dismissed = false;

export function AndroidUpdateBanner() {
  const [hidden, setHidden] = useState(dismissed);
  if (hidden || !isAndroidApp() || !androidUpdateNeeded(navigator.userAgent)) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-line bg-raised px-4 py-2 text-sm" data-actualizar-android="">
      {/* Versión 1.3.0: esta vez la APK trae una firma nueva, así que hay que desinstalar la vieja primero
          (borra lo guardado en el celular). Desde esta versión las siguientes ya se instalan encima. */}
      <p className="min-w-0 flex-1 basis-56">
        Hay una versión nueva de la app para Android. Esta vez hay que desinstalar la app vieja antes de instalar la nueva, y eso
        borra lo guardado en el celular: primero descarga tu copia de seguridad en Configuración y luego restáurala en la app nueva.
      </p>
      <Button variant="primary" className="min-h-9" onClick={() => window.open(ANDROID_APK_URL, '_blank')}>
        <Download size={15} aria-hidden />
        Descargar
      </Button>
      <IconButton
        label="Después"
        onClick={() => {
          dismissed = true;
          setHidden(true);
        }}
      >
        <X size={16} aria-hidden />
      </IconButton>
    </div>
  );
}
