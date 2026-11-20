// Kit de marca en memoria (mejora, bloque 5) y lo que hace en el editor: poner un color de la marca
// en lo elegido, insertar un texto con la tipografía de su papel o un logo, y aplicar el kit entero
// a la página con un clic. Cada cambio del diseño es un paso de deshacer.
import { create } from 'zustand';
import { DEFAULT_BRAND_KIT, applyBrandToPage, type BrandKit, type FontRole } from '../core/brand/kit';
import { isImageMime } from '../core/assets/types';
import { DESIGN_DEFAULTS } from '../core/document/defaults';
import type { DocumentObject, TextObject } from '../core/document/model';
import { findObject, isLockedInTree } from '../core/document/tree';
import { t } from '../i18n/es-MX';
import { loadBrandKit, saveBrandKit } from '../storage/brand';
import type { AssetRecord } from '../storage/types';
import { backgroundIsDark, insertImage, insertReadyObjects, newObjectBase, patchMany, replaceCurrentPage, setBackground } from './editor/actions';
import { getEngine } from './editor/session';
import { currentPage, useEditor } from './editor/store';
import { toastError, toastSuccess } from './toasts';

interface BrandState {
  kit: BrandKit;
  status: 'idle' | 'loading' | 'ready';
}

export const useBrand = create<BrandState>(() => ({ kit: DEFAULT_BRAND_KIT, status: 'idle' }));

/** Lee el kit guardado la primera vez que alguien lo necesita. */
export function ensureBrandLoaded(): void {
  if (useBrand.getState().status !== 'idle') return;
  useBrand.setState({ status: 'loading' });
  loadBrandKit()
    .then((kit) => useBrand.setState({ kit, status: 'ready' }))
    .catch(() => useBrand.setState({ status: 'ready' }));
}

/** Cambia el kit, lo muestra al instante y lo guarda en el navegador. */
export async function updateBrand(change: (kit: BrandKit) => BrandKit): Promise<void> {
  const before = useBrand.getState().kit;
  const next = change(before);
  if (next === before) return;
  useBrand.setState({ kit: next, status: 'ready' });
  try {
    await saveBrandKit(next);
  } catch (error) {
    toastError(error);
  }
}

/** Lo elegido que se puede cambiar (no bloqueado). */
function editableChosen(): DocumentObject[] {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!page) return [];
  return state.selection
    .map((id) => findObject(page.objects, id))
    .filter((object): object is DocumentObject => object !== undefined && !isLockedInTree(page.objects, object.id));
}

/** Pone un color en lo elegido (texto, forma, línea o marco). Sin nada elegido, es el fondo de la página. */
export function applyBrandColor(color: string): void {
  const state = useEditor.getState();
  if (state.readOnly || !state.doc) return;
  const chosen = editableChosen();
  if (chosen.length === 0) {
    setBackground({ type: 'solid', color });
    return;
  }
  const patches = chosen.flatMap((object): { id: string; patch: Partial<DocumentObject> }[] => {
    switch (object.type) {
      case 'text':
        return [{ id: object.id, patch: { color, gradient: null } as Partial<TextObject> }];
      case 'rect':
      case 'ellipse':
      case 'polygon':
      case 'star':
        return [{ id: object.id, patch: { fill: color, gradient: null } as Partial<DocumentObject> }];
      case 'line':
        return [{ id: object.id, patch: { stroke: color } as Partial<DocumentObject> }];
      case 'frame':
        return [{ id: object.id, patch: { fill: color } as Partial<DocumentObject> }];
      default:
        return [];
    }
  });
  patchMany(patches);
}

/** Texto nuevo con la tipografía de un papel del kit (título, subtítulo o cuerpo). */
export async function insertBrandText(role: FontRole): Promise<string | null> {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page || state.readOnly) return null;
  const { kit } = useBrand.getState();
  const short = Math.min(state.doc.width, state.doc.height);
  const fontSize = Math.round(short * (role === 'title' ? 0.1 : role === 'subtitle' ? 0.06 : 0.035));
  const width = Math.round(state.doc.width * 0.7);
  const dark = backgroundIsDark(page.background);
  const fallback = dark ? DESIGN_DEFAULTS.white : DESIGN_DEFAULTS.ink;
  const text: TextObject = {
    ...newObjectBase(t.redes.brand.roleNames[role]),
    x: Math.round((state.doc.width - width) / 2),
    y: Math.round(state.doc.height / 2 - fontSize * 0.6),
    width,
    height: Math.round(fontSize * 1.25),
    type: 'text',
    text: t.redes.brand.roleSample[role],
    fontFamily: kit.fonts[role],
    fontSize,
    fontWeight: role === 'body' ? 400 : role === 'subtitle' ? 600 : 800,
    italic: false,
    underline: false,
    color: fallback,
    align: 'center',
    lineHeight: 1.25,
    letterSpacing: 0,
    stroke: null,
    strokeWidth: 0,
    gradient: null,
    curve: 0,
  };
  const engine = getEngine();
  await engine?.prepareFonts([text]);
  const measured = engine ? { ...text, height: engine.measureText(text).height } : text;
  insertReadyObjects([measured]);
  return measured.id;
}

export function insertBrandLogo(asset: AssetRecord): void {
  if (useEditor.getState().readOnly) return;
  insertImage(asset);
}

/** Aplica tipografías y colores del kit a la página actual (un paso). */
export async function applyBrandKitToPage(): Promise<void> {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!state.doc || !page || state.readOnly) return;
  const { kit } = useBrand.getState();
  const families = Object.values(kit.fonts).map((fontFamily) => ({ ...newObjectBase(''), x: 0, y: 0, width: 10, height: 10, type: 'text', text: 'a', fontFamily, fontSize: 12, fontWeight: 400, italic: false, underline: false, color: DESIGN_DEFAULTS.ink, align: 'left', lineHeight: 1.2, letterSpacing: 0, stroke: null, strokeWidth: 0, gradient: null, curve: 0 }) satisfies TextObject);
  const engine = getEngine();
  await engine?.prepareFonts(families);
  const size = { width: state.doc.width, height: state.doc.height };
  replaceCurrentPage((current) => {
    const next = applyBrandToPage(current, kit, size);
    if (!engine) return next;
    // Con otra tipografía cambia el alto de cada texto: se mide de nuevo.
    const measure = (object: DocumentObject): DocumentObject => {
      if (object.type === 'text' && object.curve === 0) return { ...object, height: engine.measureText(object).height };
      if (object.type === 'group') return { ...object, children: object.children.map(measure) };
      return object;
    };
    return { ...next, objects: next.objects.map(measure) };
  });
  toastSuccess(t.redes.brand.applied);
}

/** Sube imágenes como logos: entran en la biblioteca y en el kit. */
export async function addBrandLogos(assets: readonly AssetRecord[]): Promise<number> {
  const images = assets.filter((asset) => isImageMime(asset.type));
  if (images.length === 0) return 0;
  await updateBrand((kit) => ({ ...kit, logos: [...new Set([...kit.logos, ...images.map((asset) => asset.id)])].slice(0, 12) }));
  return images.length;
}
