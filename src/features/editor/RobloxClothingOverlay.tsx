// Guía de la ropa clásica de Roblox (versión 1.2.2, etapa 3): en una hoja de 585 × 559 marca con
// línea punteada cada cara del torso y de los brazos o piernas, con su nombre. Es interfaz, no
// lienzo: nunca se exporta. Se oculta con «Zonas seguras» en las ayudas del lienzo.
import { CLOTHING_REGIONS, isClothingSheet } from '../../core/roblox/clothing';
import { t } from '../../i18n/es-MX';
import { useEditor, useViewport } from '../../state/editor/store';
import { useSettings } from '../../state/settings';

export function RobloxClothingOverlay() {
  const doc = useEditor((state) => state.doc);
  const enabled = useSettings((state) => state.editorHelpers.safeZones);
  const { zoom, panX, panY } = useViewport();
  if (!doc || !enabled || !isClothingSheet(doc)) return null;
  const labelled = zoom * 64 > 72;
  return (
    <div className="pin-zones" style={{ left: panX, top: panY }} aria-hidden data-guia-roblox="">
      {CLOTHING_REGIONS.map((region) => (
        <div
          key={`${region.part}-${region.face}`}
          className="roblox-region"
          style={{ left: region.x * zoom, top: region.y * zoom, width: region.width * zoom, height: region.height * zoom }}
        >
          {labelled && <span className="roblox-region-tag">{`${t.editor.robloxRegions[region.part]} ${t.editor.robloxRegions.faces[region.face]}`}</span>}
        </div>
      ))}
    </div>
  );
}
