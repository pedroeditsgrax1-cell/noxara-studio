// Lo que entra al lienzo desde fuera: archivos soltados, pegados o importados.
import { isAudioMime, isFontMime, isImageMime, isVideoMime } from '../../core/assets/types';
import { addAudioClip, insertVideo } from '../../state/editor/animation';
import { NoxaraError } from '../../core/errors';
import { fitName } from '../../core/names';
import { sanitizeSvg, type SvgResult } from '../../core/svg/sanitize';
import { t } from '../../i18n/es-MX';
import { frameAt, insertImage, insertVector, setObjectImage } from '../../state/editor/actions';
import { toastError, toastErrorText, toastSuccess } from '../../state/toasts';
import type { AssetRecord } from '../../storage/types';
import { importFiles } from '../library/actions';

const OFFSET_BETWEEN_FILES = 24;

function reportDropped(result: SvgResult): void {
  if (result.dropped > 0) toastErrorText(t.elements.svgDropped(result.dropped));
}

function insertSanitized(source: string, name: string): boolean {
  try {
    const result = sanitizeSvg(source);
    insertVector(result, fitName(name, t.editor.types.vector));
    reportDropped(result);
    return true;
  } catch (error) {
    if (!(error instanceof NoxaraError) || error.code !== 'svg-unusable') toastError(error);
    return false;
  }
}

/** Convierte un SVG en formas editables. Si no se puede, entra como imagen: nunca se pierde. */
export async function importSvgFile(file: File): Promise<void> {
  if (insertSanitized(await file.text(), file.name.replace(/\.[^.]+$/, ''))) return;
  const [asset] = await importFiles([file]);
  if (!asset) return;
  insertImage(asset);
  toastSuccess(t.elements.svgAsImage);
}

export async function insertEditableAsset(asset: AssetRecord): Promise<void> {
  if (!insertSanitized(await asset.blob.text(), asset.name)) toastErrorText(t.errors['svg-unusable']);
}

/** Inserta archivos en un punto de la página. Una imagen soltada sobre un marco lo llena. */
export async function placeFiles(files: readonly File[], at?: { x: number; y: number }): Promise<void> {
  const assets = await importFiles(files);
  const images = assets.filter((asset) => isImageMime(asset.type));
  for (const [index, asset] of assets.entries()) {
    if (isFontMime(asset.type)) toastSuccess(t.fonts.imported(asset.name));
    // Etapa 9: un vídeo entra como objeto; un audio, como pista del diseño.
    if (isVideoMime(asset.type)) insertVideo(asset, at ? { x: at.x + index * OFFSET_BETWEEN_FILES, y: at.y + index * OFFSET_BETWEEN_FILES } : undefined);
    if (isAudioMime(asset.type)) addAudioClip(asset);
  }
  images.forEach((asset, index) => {
    const offset = index * OFFSET_BETWEEN_FILES;
    const point = at ? { x: at.x + offset, y: at.y + offset } : undefined;
    const frame = point && index === 0 ? frameAt(point) : null;
    if (frame) setObjectImage(frame.id, asset);
    else insertImage(asset, point);
  });
}
