// Herramientas del modo foto, en el riel donde normalmente se insertan objetos.
import { Bandage, Brush, Crop, Eraser, Expand, ImageUpscale, Scan, Scissors, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { t } from '../../i18n/es-MX';
import { setPhotoTool } from '../../state/photo/actions';
import { usePhoto, type PhotoTool } from '../../state/photo/store';
import { ensureRetouchRights } from '../retouch/rights';

const TOOLS: readonly [PhotoTool, LucideIcon][] = [
  ['adjust', SlidersHorizontal],
  ['crop', Crop],
  ['perspective', Scan],
  ['mask', Brush],
  // Borrador (mejora, bloque 1): el icono de la goma pasa a él; «Eliminar objetos» repara.
  ['erase', Eraser],
  ['background', Scissors],
  ['retouch', Bandage],
  ['upscale', ImageUpscale],
  ['expand', Expand],
];

const TITLES: Partial<Record<PhotoTool, string>> = { retouch: t.retouch.title, upscale: t.upscale.rail, background: t.matte.rail, expand: t.expand.rail };

/** Eliminar objetos pide antes confirmar los derechos sobre la foto (una vez por proyecto). */
async function choose(tool: PhotoTool): Promise<void> {
  if (tool === 'retouch' && !(await ensureRetouchRights())) return;
  if (!usePhoto.getState().target) return;
  setPhotoTool(tool);
}

export function PhotoRail() {
  const tool = usePhoto((state) => state.tool);
  return (
    <nav
      aria-label={t.photo.tools.label}
      className="rail flex flex-none flex-row items-center gap-1 overflow-x-auto p-1 md:w-[72px] md:flex-col md:overflow-x-visible md:overflow-y-auto"
    >
      {TOOLS.map(([id, Icon]) => {
        const label = t.photo.tools[id];
        return (
          <button
            key={id}
            type="button"
            aria-label={TITLES[id] ?? label}
            aria-pressed={tool === id}
            title={TITLES[id] ?? label}
            className="tool-button"
            data-photo-tool={id}
            onClick={() => void choose(id)}
          >
            <Icon size={20} aria-hidden />
            <span className="tool-button-label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
