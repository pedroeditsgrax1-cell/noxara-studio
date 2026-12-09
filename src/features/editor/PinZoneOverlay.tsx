// Guía de los pines (versión 1.2.2): sobre cada círculo del tamaño de un papel de pin dibuja con
// línea punteada lo que se verá al frente del botón (44 mm en un papel de 54 mm) y la zona segura
// (40 mm) donde van caras, texto y logos. Es interfaz, no lienzo: nunca se imprime ni se exporta.
// Se oculta con «Zonas seguras» en las ayudas del lienzo.
import { pinZones } from '../../core/print/pin-zones';
import { t } from '../../i18n/es-MX';
import { currentPage, useEditor, useViewport } from '../../state/editor/store';
import { useSettings } from '../../state/settings';

export function PinZoneOverlay() {
  const doc = useEditor((state) => state.doc);
  const page = useEditor(currentPage);
  const enabled = useSettings((state) => state.editorHelpers.safeZones);
  const { zoom, panX, panY } = useViewport();
  if (!doc || !page || !enabled) return null;
  const zones = pinZones(page.objects, doc.dpi);
  if (zones.length === 0) return null;
  const circle = (cx: number, cy: number, radius: number, kind: string) => (
    <div
      className={`pin-zone pin-zone-${kind}`}
      style={{ left: (cx - radius) * zoom, top: (cy - radius) * zoom, width: radius * 2 * zoom, height: radius * 2 * zoom }}
    />
  );
  // Con letrero solo el primero, salvo que haya zoom de sobra: en una hoja llena se enciman.
  const roomy = zoom * zones[0]!.faceRadius * 2 > 240;
  const labelled = (index: number) => zoom * zones[0]!.safeRadius > 40 && (roomy || index === 0);
  return (
    <div className="pin-zones" style={{ left: panX, top: panY }} aria-hidden data-zonas-pin="">
      {zones.map((zone, index) => (
        <div key={zone.id}>
          {circle(zone.cx, zone.cy, zone.faceRadius, 'frente')}
          {circle(zone.cx, zone.cy, zone.safeRadius, 'segura')}
          {labelled(index) && (
            <span className="pin-zone-tag" style={{ left: zone.cx * zoom, top: (zone.cy + zone.safeRadius) * zoom }}>
              {t.editor.pinZones.tag(zone.size.face, zone.size.safe)}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
