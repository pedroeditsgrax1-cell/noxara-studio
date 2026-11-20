// Guía de zonas seguras (mejora, bloque 4): en historias y videos verticales marca con un rayado
// las franjas que suelen tapar las apps de redes (arriba, abajo y a la derecha). Es una ayuda del
// editor: nunca sale en lo exportado. Se oculta con «Zonas seguras» en las ayudas del lienzo.
import { safeZone } from '../../core/video/safe-zone';
import { t } from '../../i18n/es-MX';
import { useEditor, useViewport } from '../../state/editor/store';
import { useSettings } from '../../state/settings';

export function SafeZoneOverlay() {
  const doc = useEditor((state) => state.doc);
  const enabled = useSettings((state) => state.editorHelpers.safeZones);
  const { zoom, panX, panY } = useViewport();
  if (!doc || !enabled) return null;
  const zone = safeZone(doc);
  if (!zone) return null;
  const width = doc.width * zoom;
  const height = doc.height * zoom;
  const band = (left: number, top: number, w: number, h: number, name: string) => (
    <div className="safe-band" style={{ left: left * zoom, top: top * zoom, width: w * zoom, height: h * zoom }} data-zona-tapada={name} />
  );
  return (
    <div
      className="safe-zones"
      style={{ left: panX, top: panY, width, height }}
      aria-hidden
      data-zonas-seguras=""
    >
      {band(0, 0, doc.width, zone.top, 'arriba')}
      {band(0, zone.bottom, doc.width, doc.height - zone.bottom, 'abajo')}
      {band(zone.right, zone.top, doc.width - zone.right, zone.bottom - zone.top, 'derecha')}
      <div className="safe-frame" style={{ left: zone.left * zoom, top: zone.top * zoom, width: (zone.right - zone.left) * zoom, height: (zone.bottom - zone.top) * zoom }}>
        <span className="safe-tag">{t.editor.safeZones.tag}</span>
      </div>
    </div>
  );
}
