// Fondos listos (versión 1.2.2): fondos, texturas y efectos que la app dibuja sola (aurora, bokeh,
// galaxia, ondas, confeti…). Libres de usar: no vienen de fotos de nadie. Al elegir uno se dibuja al
// tamaño de la página, se guarda en la Biblioteca y queda de fondo (se puede editar como foto).
import { Shuffle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { paintBackground, RECIPES, type BackgroundRecipe } from '../../../core/backgrounds/generate';
import { assetRef } from '../../../core/document/model';
import { mutate } from '../../../state/data';
import { setBackground } from '../../../state/editor/actions';
import { useEditor } from '../../../state/editor/store';
import { toastError } from '../../../state/toasts';
import { addAssets } from '../../../storage/assets';
import { prepareAsset } from '../../library/prepare';

const THUMB = { width: 96, height: 128 };
/** Lado mayor del fondo generado: suficiente para imprimir carta a 200 ppp sin pesar demasiado. */
const MAX_SIDE = 2400;

function thumbnail(recipe: BackgroundRecipe, seed: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = THUMB.width;
  canvas.height = THUMB.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  paintBackground(ctx, THUMB.width, THUMB.height, recipe, seed);
  return canvas.toDataURL('image/jpeg', 0.8);
}

async function makeBackground(recipe: BackgroundRecipe, seed: number, width: number, height: number): Promise<void> {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  paintBackground(ctx, canvas.width, canvas.height, recipe, seed);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('canvas');
  const asset = await prepareAsset(new File([blob], `Fondo ${recipe.name}.jpg`, { type: 'image/jpeg' }));
  await mutate(() => addAssets([asset]));
  setBackground({ type: 'image', src: assetRef(asset.id), fit: 'cover', scale: 1 });
}

export function ReadyBackgrounds({ disabled }: { disabled: boolean }) {
  const [seed, setSeed] = useState(1);
  const [busy, setBusy] = useState<number | null>(null);
  const thumbs = useMemo(() => RECIPES.map((recipe, index) => thumbnail(recipe, seed * 1000 + index)), [seed]);

  const pick = async (index: number) => {
    const doc = useEditor.getState().doc;
    const recipe = RECIPES[index];
    if (!doc || !recipe) return;
    setBusy(index);
    try {
      await makeBackground(recipe, seed * 1000 + index, doc.width, doc.height);
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-2" data-fondos-listos="">
      <div className="flex items-center justify-between">
        <p className="field-label">Fondos listos (libres)</p>
        <button type="button" className="panel-link" disabled={disabled} onClick={() => setSeed((value) => value + 1)}>
          <Shuffle size={13} aria-hidden />
          Otras variaciones
        </button>
      </div>
      <div className="grid max-h-72 grid-cols-4 gap-1 overflow-y-auto">
        {RECIPES.map((recipe, index) => (
          <button
            key={recipe.name}
            type="button"
            className="swatch-tile"
            title={recipe.name}
            aria-label={`Usar el fondo ${recipe.name}`}
            disabled={disabled || busy !== null}
            aria-busy={busy === index}
            onClick={() => void pick(index)}
          >
            {thumbs[index] && <img src={thumbs[index]} alt="" className="block aspect-[3/4] w-full object-cover" />}
          </button>
        ))}
      </div>
    </div>
  );
}
