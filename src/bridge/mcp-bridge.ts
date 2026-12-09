// Puente entre NOXARA STUDIO y un servidor MCP local (carpeta `mcp/` del repositorio).
// Con él, cualquier app de IA compatible con MCP (Claude Desktop, Cursor, VS Code, LM Studio…)
// puede crear y editar diseños. Solo habla con 127.0.0.1: nada sale del equipo, y solo se
// activa si la persona lo enciende en Configuración (o abre la app con ?ia=on).
//
// Si el proyecto está abierto en el editor, los cambios entran por applyDocument: se ven al
// momento, se deshacen con Ctrl+Z y se guardan como cualquier edición. Si no, se escriben en la
// base y Noxara guarda antes una versión cuando corresponde (pestaña Versiones).
import { APP_TOOL_METHODS, APP_TOOLS } from './app-tools';
import { paths } from '../app/paths';
import { APP_VERSION } from '../core/app-info';
import { cloneDocument, createDocument } from '../core/document/create';
import { parseDocument } from '../core/document/validate';
import { UNITS, checkPixelSize, fromPixels, toPixels, type Unit } from '../core/document/units';
import type { NoxaraDocument } from '../core/document/model';
import { isDesktopApp } from '../config/links';
import { renderPageBlob } from '../editor-engine/render-page';
import { exportProject } from '../project-format/write';
import { importProjectBytes } from '../project-format/import';
import { addAssets, getAsset, listLibraryAssets } from '../storage/assets';
import { prepareAsset } from '../features/library/prepare';
import { noxaraFileName, NOXARA_EXTENSION } from '../project-format/format';
import { pageFileName, rasterPlan } from '../core/export/plan';
import { createProject, getDocument, getProject, listProjects, saveDocument } from '../storage/projects';
import type { ProjectMeta } from '../storage/types';
import { applyProjectMeta, mutate as mutateData } from '../state/data';
import { applyDocument, flushNow } from '../state/editor/session';
import { currentPage, useEditor } from '../state/editor/store';
import { announceChange } from '../state/sync';
import { errorMessage, toastSuccess } from '../state/toasts';
import { NoxaraError } from '../core/errors';
import { encodeQr, QrTooLongError } from '../core/qr/encode';
import { QR_DEFAULT_LOOK, qrParts, type QrEyeStyle, type QrModuleStyle } from '../core/qr/vector';
import { bridgeEnabled, bridgePort, useBridge } from './bridge-state';
import {
  BridgeError,
  animateObject,
  setPageTiming,
  addObjects,
  addPage,
  deleteObjects,
  deletePage,
  editObject,
  readPage,
  renamePage,
  reorderObject,
  resolvePage,
  setPageBackground,
  summarize,
  toBackground,
  type PageRef,
} from './doc-ops';

type Params = Record<string, unknown>;

// ---------- utilidades ----------

/** Navega sin recargar: el enrutador escucha popstate y lee la dirección nueva. */
function navigate(path: string): void {
  const state = window.history.state as { idx?: number } | null;
  const idx = (typeof state?.idx === 'number' ? state.idx : 0) + 1;
  window.history.pushState({ usr: null, key: Math.random().toString(36).slice(2, 10), idx }, '', path);
  window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
}

function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function describeMeta(meta: ProjectMeta) {
  return {
    id: meta.id,
    nombre: meta.name,
    paginas: meta.pageCount,
    anchoPx: meta.width,
    altoPx: meta.height,
    unidad: meta.unit,
    dpi: meta.dpi,
    medida: `${round(fromPixels(meta.width, meta.unit, meta.dpi))} × ${round(fromPixels(meta.height, meta.unit, meta.dpi))} ${meta.unit}`,
    actualizado: new Date(meta.updatedAt).toISOString(),
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** El proyecto abierto en el editor, si lo hay y es editable. */
function openEditor(): { projectId: string; doc: NoxaraDocument; pageId: string | null; readOnly: boolean } | null {
  const state = useEditor.getState();
  if (!state.projectId || !state.doc) return null;
  return { projectId: state.projectId, doc: state.doc, pageId: state.pageId, readOnly: state.readOnly };
}

/**
 * Acepta el id, el nombre exacto (sin distinguir mayúsculas) o nada: sin proyecto se usa el que
 * está abierto en el editor. Lo que está en la papelera no cuenta.
 */
async function resolveProject(ref: unknown): Promise<ProjectMeta> {
  const all = (await listProjects()).filter((project) => project.trashedAt === null);
  if (ref === undefined || ref === null || ref === '' || ref === 'actual') {
    const open = openEditor();
    const meta = open ? all.find((project) => project.id === open.projectId) : undefined;
    if (meta) return meta;
    throw new BridgeError('No hay ningún proyecto abierto en el editor. Indica cuál (id o nombre); noxara_listar_proyectos los muestra.');
  }
  const text = String(ref).trim();
  const byId = all.find((project) => project.id === text);
  if (byId) return byId;
  const byName = all.filter((project) => project.name.toLowerCase() === text.toLowerCase());
  if (byName.length === 1 && byName[0]) return byName[0];
  if (byName.length > 1) throw new BridgeError(`Hay ${byName.length} proyectos llamados «${text}». Usa su id: ${byName.map((p) => p.id).join(', ')}.`);
  throw new BridgeError(`No encuentro el proyecto «${text}». Usa noxara_listar_proyectos.`);
}

/** El documento más reciente: el del editor si está abierto (con lo aún no guardado), si no el de la base. */
async function readDocument(ref: unknown): Promise<{ meta: ProjectMeta; doc: NoxaraDocument; live: boolean }> {
  const meta = await resolveProject(ref);
  const open = openEditor();
  if (open && open.projectId === meta.id) return { meta, doc: open.doc, live: true };
  const doc = await getDocument(meta.id);
  if (!doc) throw new BridgeError('No pude leer el proyecto.');
  return { meta, doc, live: false };
}

/** La página a usar: la indicada, o la que se ve en el editor, o la primera. */
function pageRef(value: unknown, doc: NoxaraDocument, live: boolean): PageRef {
  if (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) return value;
  const open = openEditor();
  if (live && open?.pageId && doc.pages.some((page) => page.id === open.pageId)) return open.pageId;
  return 1;
}

interface ChangeResult {
  doc: NoxaraDocument;
  /** Página que conviene mostrar en el editor tras el cambio. */
  pageId?: string;
  /** Objetos que conviene dejar seleccionados. */
  selection?: string[];
}

/** Aplica un cambio en el editor (en vivo, con deshacer) o en la base si el proyecto está cerrado. */
async function change(ref: unknown, run: (doc: NoxaraDocument, live: boolean) => ChangeResult): Promise<{ meta: ProjectMeta; doc: NoxaraDocument; live: boolean }> {
  const meta = await resolveProject(ref);
  const open = openEditor();
  if (open && open.projectId === meta.id) {
    if (open.readOnly) throw new BridgeError('El proyecto está en modo de solo lectura en el editor. Resuelve el aviso en Noxara y vuelve a intentarlo.');
    const result = run(open.doc, true);
    const keepPage = open.pageId && result.doc.pages.some((page) => page.id === open.pageId) ? open.pageId : result.doc.pages[0]?.id;
    const pageId = result.pageId ?? keepPage ?? undefined;
    applyDocument(result.doc, { key: null, ...(pageId ? { pageId } : {}), ...(result.selection ? { selection: result.selection } : {}) });
    return { meta, doc: result.doc, live: true };
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const [fresh, stored] = await Promise.all([getProject(meta.id), getDocument(meta.id)]);
    if (!fresh || !stored) throw new BridgeError('No pude leer el proyecto.');
    const result = run(stored, false);
    const saved = await saveDocument(result.doc, { baseRevision: fresh.revision ?? 0 });
    if (saved.status === 'saved') {
      applyProjectMeta(saved.meta);
      announceChange();
      return { meta: saved.meta, doc: result.doc, live: false };
    }
  }
  throw new BridgeError('Otra pestaña está guardando este proyecto. Vuelve a intentarlo en un momento.');
}

function where(live: boolean): string {
  return live ? 'editor (en vivo; se deshace con Ctrl+Z)' : 'guardado en la base';
}

const loadAsset = async (id: string) => (await getAsset(id))?.blob;

/** Ids de las imágenes de la Biblioteca: la IA puede ponerlas en cualquier proyecto. */
async function libraryIds(): Promise<Set<string>> {
  return new Set((await listLibraryAssets()).map((asset) => asset.id));
}

/** Páginas pedidas (números desde 1, ids o nombres) como índices; sin lista, todas. */
function pageIndices(doc: NoxaraDocument, value: unknown): number[] {
  if (value === undefined || value === null || value === '' || value === 'todas') return doc.pages.map((_, index) => index);
  const list = Array.isArray(value) ? value : [value];
  return list.map((ref) => doc.pages.indexOf(resolvePage(doc, ref as PageRef)));
}

function fileBase(doc: NoxaraDocument): string {
  return noxaraFileName(doc.name).slice(0, -NOXARA_EXTENSION.length);
}

const IMAGE_FORMATS: Record<string, { mime: 'image/png' | 'image/jpeg' | 'image/webp'; ext: string }> = {
  png: { mime: 'image/png', ext: 'png' },
  jpg: { mime: 'image/jpeg', ext: 'jpg' },
  jpeg: { mime: 'image/jpeg', ext: 'jpg' },
  webp: { mime: 'image/webp', ext: 'webp' },
};

/** Espera el archivo que entrega una exportación de Noxara (PDF o video) en lugar de descargarlo. */
async function captureExport(run: (deliver: (blob: Blob, name: string) => void) => Promise<boolean>): Promise<{ blob: Blob; name: string }> {
  const box: { file?: { blob: Blob; name: string } } = {};
  const ok = await run((blob, name) => {
    box.file = { blob, name };
  });
  const file = box.file;
  if (!ok || !file) throw new BridgeError('La exportación no terminó (se canceló o falló). Noxara muestra el motivo en pantalla.');
  return file;
}

/**
 * Lo que solo sabe hacer el editor (pistas de audio y subtítulos): abre el proyecto si hace
 * falta, espera a que cargue, va a la página pedida y ejecuta `work`.
 */
async function withEditor<T>(projectRef: unknown, pageRef: unknown, work: () => Promise<T> | T): Promise<T> {
  const meta = await resolveProject(projectRef);
  if (openEditor()?.projectId !== meta.id) {
    navigate(paths.project(meta.id));
    const started = Date.now();
    while (openEditor()?.projectId !== meta.id) {
      if (Date.now() - started > 20000) throw new BridgeError('El editor no terminó de abrir el proyecto. Vuelve a intentarlo.');
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  const editor = openEditor();
  if (!editor) throw new BridgeError('El editor no está listo.');
  if (editor.readOnly) throw new BridgeError('Ese proyecto está en la papelera o es de solo lectura.');
  if (pageRef !== undefined && pageRef !== null && pageRef !== '') {
    const page = resolvePage(editor.doc, pageRef as PageRef);
    useEditor.setState({ pageId: page.id });
  }
  return work();
}

// ---------- métodos que llama el servidor MCP ----------

const methods: Record<string, (params: Params) => Promise<unknown>> = {
  async estado() {
    const open = openEditor();
    const state = useEditor.getState();
    const page = open ? currentPage(state) : null;
    return {
      app: 'NOXARA STUDIO',
      version: APP_VERSION,
      escritorio: isDesktopApp(),
      ruta: window.location.pathname,
      proyectoAbierto: open
        ? {
            id: open.projectId,
            nombre: open.doc.name,
            anchoPx: open.doc.width,
            altoPx: open.doc.height,
            paginaActual: page ? open.doc.pages.indexOf(page) + 1 : null,
            paginas: open.doc.pages.length,
            seleccion: state.selection,
            soloLectura: open.readOnly,
          }
        : null,
    };
  },

  async listar_proyectos() {
    return (await listProjects()).filter((project) => project.trashedAt === null).map(describeMeta);
  },

  async crear_proyecto(params) {
    const unit = String(params.unidad ?? 'px') as Unit;
    if (!UNITS.includes(unit)) throw new BridgeError(`Unidad inválida. Usa ${UNITS.join(', ')}.`);
    const dpi = Number(params.dpi ?? (unit === 'px' ? 72 : 300));
    const width = Number(params.ancho);
    const height = Number(params.alto);
    if (!(width > 0 && height > 0 && dpi >= 1 && dpi <= 2400)) throw new BridgeError('Ancho, alto y dpi deben ser números positivos.');
    // El documento guarda su tamaño en píxeles; la unidad solo dice cómo mostrarlo.
    const widthPx = toPixels(width, unit, dpi);
    const heightPx = toPixels(height, unit, dpi);
    const issue = checkPixelSize(widthPx, heightPx);
    if (issue) throw new BridgeError(`Tamaño no permitido (${issue}): ${widthPx} × ${heightPx} px.`);
    const name = String(params.nombre ?? 'Diseño con IA').trim().slice(0, 120) || 'Diseño con IA';
    const doc = createDocument({ name, kind: 'custom', width: widthPx, height: heightPx, unit, dpi }, 'Página 1');
    const meta = await mutateData(() => createProject(doc));
    if (params.abrir !== false) navigate(paths.project(meta.id));
    return describeMeta(meta);
  },

  async resumen(params) {
    const { doc, live } = await readDocument(params.proyecto);
    return { ...summarize(doc), fuente: live ? 'editor' : 'base' };
  },

  async leer_pagina(params) {
    const { doc, live } = await readDocument(params.proyecto);
    return readPage(doc, pageRef(params.pagina, doc, live), params.completo === true);
  },

  async ver_pagina(params) {
    const { doc, live } = await readDocument(params.proyecto);
    const page = resolvePage(doc, pageRef(params.pagina, doc, live));
    const side = Math.min(2000, Math.max(256, Number(params.lado ?? 1200) || 1200));
    const scale = Math.min(1, side / Math.max(doc.width, doc.height));
    const blob = await renderPageBlob(doc, page, async (id) => (await getAsset(id))?.blob, { scale, type: 'image/jpeg', quality: 0.86 });
    return {
      mime: 'image/jpeg',
      base64: toBase64(new Uint8Array(await blob.arrayBuffer())),
      pagina: doc.pages.indexOf(page) + 1,
      anchoPx: Math.round(doc.width * scale),
      altoPx: Math.round(doc.height * scale),
      escala: round(scale),
    };
  },

  async agregar_objetos(params) {
    let ids: string[] = [];
    const library = await libraryIds();
    const result = await change(params.proyecto, (doc, live) => {
      const page = resolvePage(doc, pageRef(params.pagina, doc, live));
      const made = addObjects(doc, page.id, params.objetos, library);
      ids = made.ids;
      return { doc: made.doc, pageId: page.id, selection: made.ids };
    });
    return { ids, donde: where(result.live), proyecto: result.meta.id };
  },

  /** Versión 1.2.2: un código QR propio como dibujo vectorial (se imprime nítido). */
  async crear_qr(params) {
    const content = String(params.contenido ?? '').trim();
    if (!content) throw new BridgeError('Falta «contenido»: el enlace o texto del código.');
    const modules = (['square', 'dots', 'rounded'] as const).includes(params.puntos as QrModuleStyle) ? (params.puntos as QrModuleStyle) : 'square';
    const eyes = (['square', 'rounded', 'circle'] as const).includes(params.esquinas as QrEyeStyle) ? (params.esquinas as QrEyeStyle) : 'square';
    let vector;
    try {
      vector = qrParts(encodeQr(content, 'M'), {
        modules,
        eyes,
        color: typeof params.color === 'string' ? params.color : QR_DEFAULT_LOOK.color,
        ...(typeof params.color_esquinas === 'string' ? { eyeColor: params.color_esquinas } : {}),
        background: params.fondo === null ? null : typeof params.fondo === 'string' ? params.fondo : QR_DEFAULT_LOOK.background,
        margin: 4,
      });
    } catch (error) {
      if (error instanceof QrTooLongError) throw new BridgeError('Es demasiado texto para un código QR (usa un enlace más corto).');
      throw error;
    }
    const size = params.tamano === undefined ? 400 : Number(params.tamano);
    if (!Number.isFinite(size) || size < 40) throw new BridgeError('«tamano» debe ser de 40 px o más.');
    const spec = { type: 'vector', name: String(params.nombre ?? 'Código QR'), x: Number(params.x ?? 0), y: Number(params.y ?? 0), width: size, height: size, ...vector };
    return methods.agregar_objetos!({ proyecto: params.proyecto, pagina: params.pagina, objetos: [spec] });
  },

  async editar_objeto(params) {
    const library = await libraryIds();
    const result = await change(params.proyecto, (doc) => ({ doc: editObject(doc, String(params.objeto ?? ''), params.cambios, library) }));
    return { ok: true, donde: where(result.live) };
  },

  async eliminar_objetos(params) {
    let removed = 0;
    const result = await change(params.proyecto, (doc) => {
      const made = deleteObjects(doc, params.objetos);
      removed = made.removed;
      return { doc: made.doc, selection: [] };
    });
    return { eliminados: removed, donde: where(result.live) };
  },

  async ordenar_objeto(params) {
    const result = await change(params.proyecto, (doc) => ({ doc: reorderObject(doc, String(params.objeto ?? ''), String(params.mover ?? '')) }));
    return { ok: true, donde: where(result.live) };
  },

  async agregar_pagina(params) {
    let number = 0;
    let pageId = '';
    const result = await change(params.proyecto, (doc) => {
      const duplicate = params.duplicar as PageRef | undefined;
      const made = addPage(doc, {
        ...(typeof params.nombre === 'string' ? { name: params.nombre } : {}),
        ...(params.fondo !== undefined ? { background: toBackground(params.fondo) } : {}),
        ...(duplicate !== undefined && duplicate !== '' ? { duplicateOf: duplicate } : {}),
      });
      number = made.number;
      pageId = made.pageId;
      return { doc: made.doc, pageId: made.pageId, selection: [] };
    });
    return { pagina: number, id: pageId, donde: where(result.live) };
  },

  async eliminar_pagina(params) {
    const result = await change(params.proyecto, (doc, live) => ({ doc: deletePage(doc, pageRef(params.pagina, doc, live)), selection: [] }));
    return { paginas: result.doc.pages.length, donde: where(result.live) };
  },

  async cambiar_pagina(params) {
    const result = await change(params.proyecto, (doc, live) => {
      const page = resolvePage(doc, pageRef(params.pagina, doc, live));
      let next = doc;
      const background = toBackground(params.fondo);
      if (background) next = setPageBackground(next, page.id, background);
      if (typeof params.nombre === 'string') next = renamePage(next, page.id, params.nombre);
      if (next === doc) throw new BridgeError('Indica «fondo», «nombre» o ambos.');
      return { doc: next, pageId: page.id };
    });
    return { ok: true, donde: where(result.live) };
  },

  async abrir_proyecto(params) {
    const meta = await resolveProject(params.proyecto);
    navigate(paths.project(meta.id));
    return describeMeta(meta);
  },

  async exportar_proyecto(params) {
    const meta = await resolveProject(params.proyecto);
    if (openEditor()?.projectId === meta.id) await flushNow();
    const out = await exportProject(meta.id);
    return {
      nombreArchivo: out.fileName,
      base64: toBase64(new Uint8Array(await out.blob.arrayBuffer())),
      fuentesOmitidas: out.omittedFonts,
    };
  },

  async animar_objeto(params) {
    const result = await change(params.proyecto, (doc) => ({ doc: animateObject(doc, String(params.objeto ?? ''), params.animacion ?? null) }));
    return { ok: true, donde: where(result.live) };
  },

  async ajustar_escena(params) {
    const result = await change(params.proyecto, (doc, live) => ({
      doc: setPageTiming(doc, pageRef(params.pagina, doc, live), { duracion: params.duracion, transicion: params.transicion }),
    }));
    return { ok: true, donde: where(result.live) };
  },

  async agregar_subtitulos(params) {
    const { parseSrt, MAX_CUES } = await import('../core/video/subtitles');
    let cues: { start: number; end: number; text: string }[];
    if (typeof params.srt === 'string' && params.srt.trim() !== '') {
      cues = parseSrt(params.srt);
    } else if (Array.isArray(params.subtitulos)) {
      cues = params.subtitulos.map((item, index) => {
        const entry = item as Record<string, unknown>;
        const start = Number(entry.inicio);
        const end = Number(entry.fin);
        const text = String(entry.texto ?? '').trim();
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || start < 0 || text === '') {
          throw new BridgeError(`Subtítulo ${index + 1}: necesita «texto», «inicio» y «fin» (segundos, fin después de inicio).`);
        }
        return { start: Math.round(start * 1000), end: Math.round(end * 1000), text: text.slice(0, 2000) };
      });
    } else {
      throw new BridgeError('Manda «subtitulos» (lista de {texto, inicio, fin} en segundos) o «srt» (texto de un archivo .srt).');
    }
    if (cues.length === 0) throw new BridgeError('No hay subtítulos que poner.');
    if (cues.length > MAX_CUES) throw new BridgeError(`Máximo ${MAX_CUES} subtítulos.`);
    const style = params.estilo === undefined ? null : String(params.estilo);
    const { SUBTITLE_STYLE_IDS } = await import('../core/video/text-presets');
    if (style !== null && !(SUBTITLE_STYLE_IDS as readonly string[]).includes(style)) throw new BridgeError(`«estilo» debe ser uno de: ${SUBTITLE_STYLE_IDS.join(', ')}.`);
    return withEditor(params.proyecto, params.pagina, async () => {
      const { importCues, applySubtitlePreset } = await import('../state/editor/video');
      const added = importCues(cues);
      if (style) await applySubtitlePreset(style as Parameters<typeof applySubtitlePreset>[0]);
      return { agregados: added, omitidos: cues.length - added };
    });
  },

  async agregar_musica(params) {
    const { MUSIC_STYLES, MIN_MUSIC_S, MAX_MUSIC_S } = await import('../core/audio/music');
    const style = String(params.estilo ?? 'energetico');
    if (!(MUSIC_STYLES as readonly string[]).includes(style)) throw new BridgeError(`«estilo» debe ser uno de: ${MUSIC_STYLES.join(', ')}.`);
    const wanted = Number(params.segundos ?? 30);
    if (!Number.isFinite(wanted)) throw new BridgeError('«segundos» debe ser un número.');
    const secondsWanted = Math.min(MAX_MUSIC_S, Math.max(MIN_MUSIC_S, wanted));
    const volume = params.volumen === undefined ? 0.8 : Math.min(1, Math.max(0, Number(params.volumen)));
    return withEditor(params.proyecto, params.pagina, async () => {
      const [{ makeMusic }, { insertGeneratedAudio }] = await Promise.all([import('../animation/sounds'), import('../state/editor/pro')]);
      const audio = await makeMusic({ style: style as (typeof MUSIC_STYLES)[number], seconds: secondsWanted, loop: params.bucle === true, variant: Number(params.variante ?? 0) || 0 });
      const name = `Música ${style}`;
      const id = await insertGeneratedAudio(audio, name, { atPlayhead: false, duck: params.ducking !== false, fadeIn: 0, fadeOut: params.bucle === true ? 0 : 1500, volume });
      if (!id) throw new BridgeError('No se pudo poner la música (¿ya hay demasiados audios?).');
      return { clip: id, segundos: Math.round(audio.channels[0]!.length / audio.sampleRate) };
    });
  },

  async agregar_audio(params) {
    const name = String(params.nombre ?? 'audio').slice(0, 200);
    const bytes = fromBase64(String(params.base64 ?? ''));
    const at = params.inicio === undefined ? 0 : Number(params.inicio);
    if (!Number.isFinite(at) || at < 0) throw new BridgeError('«inicio» debe ser segundos (0 o más).');
    return withEditor(params.proyecto, params.pagina, async () => {
      const [{ importFiles }, video] = await Promise.all([import('../features/library/actions'), import('../state/editor/video')]);
      const [asset] = await importFiles([new File([new Uint8Array(bytes)], name)]);
      if (!asset) throw new BridgeError('Noxara no pudo leer ese audio (usa MP3, WAV, OGG o M4A).');
      if (!asset.type.startsWith('audio/')) throw new BridgeError('Ese archivo no es un audio.');
      const id = video.addAudioAt(asset, video.currentOffset() + Math.round(at * 1000), null, false, params.volumen === undefined ? {} : { volume: Math.min(1, Math.max(0, Number(params.volumen))) });
      if (!id) throw new BridgeError('No se pudo poner el audio (¿ya hay demasiados?).');
      return { clip: id };
    });
  },

  async listar_imagenes(params) {
    const search = String(params.buscar ?? '').trim().toLowerCase();
    const images = (await listLibraryAssets()).filter((asset) => asset.type.startsWith('image/') && asset.category !== 'font');
    const found = search ? images.filter((asset) => asset.name.toLowerCase().includes(search)) : images;
    return {
      total: found.length,
      imagenes: found.slice(0, 300).map((asset) => ({
        id: asset.id,
        nombre: asset.name,
        anchoPx: asset.width,
        altoPx: asset.height,
        tipo: asset.type,
        favorita: asset.favorite,
      })),
    };
  },

  async importar_imagen(params) {
    const name = String(params.nombre ?? 'imagen').slice(0, 200);
    const bytes = fromBase64(String(params.base64 ?? ''));
    const asset = await prepareAsset(new File([new Uint8Array(bytes)], name));
    if (!asset.type.startsWith('image/') || asset.category === 'font') throw new BridgeError('Ese archivo no es una imagen (PNG, JPG, WebP, GIF o SVG).');
    await mutateData(() => addAssets([asset]));
    return { id: asset.id, nombre: asset.name, anchoPx: asset.width, altoPx: asset.height };
  },

  async exportar_imagen(params) {
    const { doc } = await readDocument(params.proyecto);
    const format = IMAGE_FORMATS[String(params.formato ?? 'png').toLowerCase()];
    if (!format) throw new BridgeError('Formato inválido. Usa png, jpg o webp.');
    const requested = Number(params.escala ?? 1);
    if (!(requested >= 0.1 && requested <= 4)) throw new BridgeError('«escala» va de 0.1 a 4 (1 = tamaño real).');
    const plan = rasterPlan(doc, requested);
    const indices = pageIndices(doc, params.paginas);
    if (indices.length > 60) throw new BridgeError('Máximo 60 páginas por llamada.');
    const transparent = params.transparente === true && format.mime !== 'image/jpeg';
    const files: { nombreArchivo: string; mime: string; base64: string }[] = [];
    for (const index of indices) {
      const page = doc.pages[index];
      if (!page) continue;
      const blob = await renderPageBlob(doc, page, loadAsset, {
        scale: plan.scale,
        type: format.mime,
        ...(format.mime === 'image/png' ? {} : { quality: 0.92 }),
        ...(transparent ? { bare: true, paper: null } : {}),
      });
      files.push({
        nombreArchivo: pageFileName(fileBase(doc), index, doc.pages.length, format.ext),
        mime: format.mime,
        base64: toBase64(new Uint8Array(await blob.arrayBuffer())),
      });
    }
    return { archivos: files, anchoPx: plan.width, altoPx: plan.height, reducido: plan.capped };
  },

  async exportar_pdf(params) {
    const { meta, doc } = await readDocument(params.proyecto);
    const resolution = Number(params.ppp ?? 300);
    if (resolution !== 72 && resolution !== 150 && resolution !== 300) throw new BridgeError('«ppp» debe ser 72, 150 o 300.');
    const pages = pageIndices(doc, params.paginas);
    const { exportPdf } = await import('../features/export/actions');
    const file = await captureExport((deliver) =>
      exportPdf(doc, { format: 'pdf', pages, resolution, compression: params.sinPerdida === true ? 'lossless' : 'jpeg', deliver }),
    );
    return { nombreArchivo: file.name, base64: toBase64(new Uint8Array(await file.blob.arrayBuffer())), paginas: pages.length, proyecto: meta.id };
  },

  async exportar_video(params) {
    const { doc } = await readDocument(params.proyecto);
    const container = String(params.formato ?? 'mp4') === 'webm' ? 'webm' : 'mp4';
    const resolution = String(params.resolucion ?? '1080');
    if (resolution !== 'real' && resolution !== '1080' && resolution !== '720') throw new BridgeError('«resolucion» debe ser real, 1080 o 720.');
    const fps = Number(params.fps ?? 30);
    if (fps !== 24 && fps !== 30 && fps !== 60) throw new BridgeError('«fps» debe ser 24, 30 o 60.');
    const quality = String(params.calidad ?? 'high');
    if (quality !== 'high' && quality !== 'medium' && quality !== 'low') throw new BridgeError('«calidad» debe ser high, medium o low.');
    const pages = pageIndices(doc, params.paginas);
    const { exportVideo } = await import('../features/export/video');
    const file = await captureExport((deliver) => exportVideo(doc, { container, pages, resolution, fps, quality, deliver }));
    return { nombreArchivo: file.name, base64: toBase64(new Uint8Array(await file.blob.arrayBuffer())) };
  },

  async importar_archivo(params) {
    const bytes = fromBase64(String(params.base64 ?? ''));
    const name = String(params.nombre ?? '').toLowerCase();
    let meta: ProjectMeta;
    if (name.endsWith('.json')) {
      let raw: unknown;
      try {
        raw = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        throw new BridgeError('El archivo .json no es JSON válido.');
      }
      const doc = cloneDocument(parseDocument(raw));
      meta = await mutateData(() => createProject(doc));
    } else {
      meta = await mutateData(() => importProjectBytes(bytes));
    }
    if (params.abrir !== false) navigate(paths.project(meta.id));
    return describeMeta(meta);
  },
};

// ---------- conexión ----------

let socket: WebSocket | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = 2000;
let announcedClient: string | null = null;
let listening = false;

function setStatus(status: 'waiting' | 'connected' | 'replaced' | 'off', client: string | null = null): void {
  useBridge.setState({ status, client });
}

function scheduleRetry(): void {
  if (retryTimer || !bridgeEnabled()) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connect();
  }, retryDelay);
  retryDelay = Math.min(retryDelay * 1.6, 30000);
}

function connect(): void {
  if (!bridgeEnabled() || socket) return;
  let ws: WebSocket;
  try {
    ws = new WebSocket(`ws://127.0.0.1:${bridgePort()}`);
  } catch {
    scheduleRetry();
    return;
  }
  socket = ws;
  let replaced = false;
  if (useBridge.getState().status !== 'connected') setStatus('waiting');

  ws.onopen = () => {
    retryDelay = 2000;
    setStatus('connected', useBridge.getState().client);
    ws.send(JSON.stringify({ hello: { app: 'noxara', version: APP_VERSION, escritorio: isDesktopApp(), herramientas: APP_TOOLS } }));
  };

  ws.onmessage = async (event) => {
    let id: number | undefined;
    try {
      const message = JSON.parse(String(event.data)) as {
        id?: number;
        method?: string;
        params?: Params;
        hello?: { cliente?: string | null };
        bye?: string;
      };
      if (message.bye) {
        replaced = true;
        return;
      }
      if (message.hello) {
        const client = message.hello.cliente ?? null;
        setStatus('connected', client);
        if (client && client !== announcedClient) {
          announcedClient = client;
          toastSuccess(`IA conectada: ${client}`);
        }
        return;
      }
      id = message.id;
      const run = message.method ? (methods[message.method] ?? APP_TOOL_METHODS[message.method]) : undefined;
      if (!run) throw new BridgeError(`Método desconocido: ${message.method ?? '(vacío)'}. Actualiza Noxara o el conector.`);
      const result = await run(message.params ?? {});
      ws.send(JSON.stringify({ id, result: result ?? null }));
    } catch (error) {
      if (id !== undefined && ws.readyState === WebSocket.OPEN) {
        const text = error instanceof NoxaraError ? errorMessage(error) : error instanceof Error ? error.message : String(error);
        ws.send(JSON.stringify({ id, error: text }));
      }
    }
  };

  ws.onclose = () => {
    if (socket === ws) socket = null;
    if (!bridgeEnabled()) {
      setStatus('off');
      return;
    }
    if (replaced) {
      // Otra pestaña tomó la conexión: esta vuelve a intentarlo cuando la persona la use.
      setStatus('replaced');
      return;
    }
    setStatus('waiting');
    scheduleRetry();
  };

  ws.onerror = () => ws.close();
}

/** La pestaña que la persona está usando recupera la conexión si otra se la quitó. */
function takeOverOnFocus(): void {
  if (useBridge.getState().status === 'replaced' && document.visibilityState === 'visible') {
    retryDelay = 2000;
    connect();
  }
}

/** Arranca el puente si está encendido. Se llama al iniciar la app y al encenderlo en Configuración. */
export function startMcpBridge(): void {
  if (!listening) {
    listening = true;
    window.addEventListener('focus', takeOverOnFocus);
    document.addEventListener('visibilitychange', takeOverOnFocus);
  }
  if (!bridgeEnabled()) {
    setStatus('off');
    return;
  }
  retryDelay = 2000;
  connect();
}

/** Apaga el puente en esta pestaña (la preferencia se guarda aparte). */
export function stopMcpBridge(): void {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  const ws = socket;
  socket = null;
  ws?.close();
  announcedClient = null;
  setStatus('off');
}

export type ProbeResult =
  /** El conector responde y acepta esta dirección. */
  | { kind: 'ok'; app: string | null }
  /** El conector responde, pero esta dirección de Noxara no está en su lista. */
  | { kind: 'origin'; origin: string }
  /** No responde: está apagado o el navegador bloquea la red local. */
  | { kind: 'unreachable' };

/** Pregunta a la página de estado del conector, para explicar por qué no conecta. */
export async function probeConnector(): Promise<ProbeResult> {
  try {
    // `targetAddressSpace` avisa a Chrome de que se pide algo de este mismo equipo (acceso a red local).
    const init = { cache: 'no-store', targetAddressSpace: 'loopback' } as RequestInit;
    const response = await fetch(`http://127.0.0.1:${bridgePort()}/`, init);
    const data = (await response.json()) as { origenPermitido?: boolean; app?: string | null };
    if (data.origenPermitido === false) return { kind: 'origin', origin: window.location.origin };
    if (useBridge.getState().status !== 'connected') reconnectMcpBridge();
    return { kind: 'ok', app: data.app ?? null };
  } catch {
    return { kind: 'unreachable' };
  }
}

/** Reconecta, por ejemplo después de cambiar el puerto o para que esta pestaña tome la conexión. */
export function reconnectMcpBridge(): void {
  stopMcpBridge();
  startMcpBridge();
}
