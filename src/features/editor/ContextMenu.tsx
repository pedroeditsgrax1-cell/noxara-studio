// Menú del clic derecho del lienzo (mejora, bloque 1). Propio, no el del navegador: sobre un
// objeto, varios o el lienzo vacío. Se abre con el clic derecho, manteniendo pulsado con el dedo,
// con la tecla Menú o con Mayús + F10. Teclado completo (flechas, Inicio, Fin, Intro, Espacio,
// Esc, letras), submenús y atajos visibles. Cada acción es un paso de deshacer.
import {
  AlignCenterHorizontal,
  RotateCcwSquare,
  RotateCwSquare,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  BringToFront,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Paintbrush,
  PaintRoller,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eraser,
  EyeOff,
  FilePlus2,
  FlipHorizontal,
  FlipVertical,
  Grid3x3,
  Group,
  Layers,
  LayoutTemplate,
  Lock,
  LockOpen,
  Magnet,
  Maximize,
  Move,
  PaintBucket,
  Redo2,
  Replace,
  Ruler,
  Wallpaper,
  Scissors,
  SendToBack,
  SlidersHorizontal,
  Smartphone,
  SquareDashedMousePointer,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  WandSparkles,
  ZoomIn,
  type LucideIcon,
  LayoutGrid,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { canFlip } from '../../core/document/flip';
import type { DocumentObject } from '../../core/document/model';
import { isStraight } from '../../core/document/rotate';
import { PAGE_POSITIONS, type PagePosition } from '../../core/document/position';
import { findObject, isLockedInTree, parentOf } from '../../core/document/tree';
import { t } from '../../i18n/es-MX';
import {
  alignSelection,
  bringSelectionIntoPage,
  copySelection,
  cutSelection,
  deleteSelection,
  distributeSelection,
  packSelection,
  duplicateSelection,
  flipSelection,
  straightenSelection,
  turnSelection,
  groupSelection,
  hideSelection,
  pasteClipboard,
  photoToBackground,
  positionSelection,
  reorderSelection,
  selectAll,
  setSelectionLocked,
  ungroupSelection,
  copyStyle,
  pasteStyle,
  hasCopiedStyle,
} from '../../state/editor/actions';
import { toastSuccess } from '../../state/toasts';
import { closeContextMenu, useContextMenu } from '../../state/editor/context-menu';
import { readClipboard } from '../../state/editor/clipboard';
import { addBlankPage } from '../../state/editor/pages';
import { getEngine, restoreStep } from '../../state/editor/session';
import { currentPage, useEditor } from '../../state/editor/store';
import { enterPhotoMode } from '../../state/photo/actions';
import { updateSetting, useSettings } from '../../state/settings';
import { rulersKey } from '../../storage/settings';
import { hasSafeZone } from '../../core/video/safe-zone';
import { cn } from '../../ui/cn';
import { saveAsTemplate } from '../templates/mine';
import { buildTimelineMenu } from '../timeline/clipMenu';
import { SHORTCUT_LABELS } from './shortcuts';

export type MenuEntry =
  | { kind: 'action'; id: string; label: string; icon?: LucideIcon; shortcut?: string; disabled?: boolean; run: () => void }
  | { kind: 'check'; id: string; label: string; icon?: LucideIcon; checked: boolean; disabled?: boolean; run: () => void }
  | { kind: 'submenu'; id: string; label: string; icon?: LucideIcon; disabled?: boolean; items: MenuEntry[] }
  | { kind: 'heading'; id: string; label: string }
  | { kind: 'separator'; id: string };

const MENU_WIDTH = 264;
const MARGINS = [0, 2, 5] as const;

const ALIGN: readonly [Parameters<typeof alignSelection>[0], keyof typeof t.editor.align, LucideIcon][] = [
  ['left', 'left', AlignStartVertical],
  ['center-x', 'centerX', AlignCenterVertical],
  ['right', 'right', AlignEndVertical],
  ['top', 'top', AlignStartHorizontal],
  ['center-y', 'centerY', AlignCenterHorizontal],
  ['bottom', 'bottom', AlignEndHorizontal],
];

const sep = (id: string): MenuEntry => ({ kind: 'separator', id });

/** Lo seleccionado que existe en la página. */
function selectedObjects(): DocumentObject[] {
  const state = useEditor.getState();
  const page = currentPage(state);
  if (!page) return [];
  return state.selection.map((id) => findObject(page.objects, id)).filter((object): object is DocumentObject => object !== undefined);
}

function photoTarget(objects: DocumentObject[]): string | null {
  const [only] = objects;
  if (objects.length !== 1 || !only) return null;
  if (only.type === 'image' || (only.type === 'frame' && only.src)) return only.id;
  return null;
}

/** Acciones del menú según lo que hay seleccionado ahora (o según el clip o la pista del bloque 2). */
export function buildMenu(): { label: string; items: MenuEntry[] } {
  const menuTarget = useContextMenu.getState().target;
  if (menuTarget.kind !== 'canvas') return buildTimelineMenu(menuTarget);
  const state = useEditor.getState();
  const page = currentPage(state);
  const doc = state.doc;
  const readOnly = state.readOnly;
  const objects = selectedObjects();
  const pageObjects = page?.objects ?? [];
  const editable = objects.filter((object) => !isLockedInTree(pageObjects, object.id));
  const clipboard = readClipboard().length > 0;
  const helpers = useSettings.getState().editorHelpers;
  const toggle = (name: 'grid' | 'rulers' | 'rulersNarrow' | 'snap' | 'safeZones') => () => void updateSetting('editorHelpers', { ...useSettings.getState().editorHelpers, [name]: !useSettings.getState().editorHelpers[name] });
  const rulers = rulersKey();
  const vertical = doc ? hasSafeZone(doc) : false;

  if (objects.length === 0 || !page || !doc) {
    return {
      label: t.contextMenu.canvasLabel,
      items: [
        { kind: 'action', id: 'pegar', label: t.contextMenu.paste, icon: ClipboardPaste, shortcut: SHORTCUT_LABELS.paste, disabled: readOnly || !clipboard, run: pasteClipboard },
        { kind: 'action', id: 'todo', label: t.contextMenu.selectAll, icon: SquareDashedMousePointer, shortcut: SHORTCUT_LABELS.selectAll, disabled: !pageObjects.some((object) => object.visible && !object.locked), run: selectAll },
        sep('s1'),
        { kind: 'action', id: 'deshacer', label: t.contextMenu.undo, icon: Undo2, shortcut: SHORTCUT_LABELS.undo, disabled: readOnly || !state.canUndo, run: () => restoreStep('undo') },
        { kind: 'action', id: 'rehacer', label: t.contextMenu.redo, icon: Redo2, shortcut: SHORTCUT_LABELS.redo, disabled: readOnly || !state.canRedo, run: () => restoreStep('redo') },
        sep('s2'),
        { kind: 'action', id: 'ajustar', label: t.contextMenu.fit, icon: Maximize, shortcut: SHORTCUT_LABELS.fit, run: () => getEngine()?.fit() },
        { kind: 'action', id: 'zoom', label: t.contextMenu.zoom100, icon: ZoomIn, shortcut: SHORTCUT_LABELS.zoom100, run: () => getEngine()?.setZoom(1) },
        { kind: 'check', id: 'cuadricula', label: t.contextMenu.grid, icon: Grid3x3, checked: helpers.grid, run: toggle('grid') },
        { kind: 'check', id: 'reglas', label: t.contextMenu.rulers, icon: Ruler, checked: helpers[rulers], run: toggle(rulers) },
        { kind: 'check', id: 'iman', label: t.contextMenu.snap, icon: Magnet, checked: helpers.snap, run: toggle('snap') },
        ...(vertical ? [{ kind: 'check', id: 'zonas-seguras', label: t.editor.helpers.safeZones, icon: Smartphone, checked: helpers.safeZones, run: toggle('safeZones') } satisfies MenuEntry] : []),
        sep('s3'),
        { kind: 'action', id: 'pagina', label: t.contextMenu.addPage, icon: FilePlus2, shortcut: SHORTCUT_LABELS.addPage, disabled: readOnly, run: addBlankPage },
        { kind: 'action', id: 'fondo', label: t.contextMenu.background, icon: PaintBucket, disabled: readOnly, run: () => useEditor.setState({ selection: [], panelOpen: true, panelTab: 'design' }) },
        { kind: 'action', id: 'plantilla-pagina', label: t.contextMenu.savePageTemplate, icon: LayoutTemplate, run: () => void saveAsTemplate(doc as NonNullable<typeof doc>, page?.id ?? null) },
      ],
    };
  }

  const none = readOnly || editable.length === 0;
  const locked = objects.every((object) => object.locked);
  const nested = parentOf(pageObjects, objects[0]?.id ?? '') !== null;
  const target = photoTarget(objects);
  // Una imagen o un marco (también vacío) pueden recibir otra imagen.
  const replaceable = objects.length === 1 && (objects[0]?.type === 'image' || objects[0]?.type === 'frame') ? (objects[0]?.id ?? null) : null;
  const short = Math.min(doc.width, doc.height);
  const { margin } = useContextMenu.getState();
  const marginPx = Math.round((short * margin) / 100);
  const flippable = (axis: 'x' | 'y') => editable.some((object) => canFlip(object, axis));
  const photo = (tool: 'adjust' | 'erase' | 'background') => () => target && enterPhotoMode({ kind: 'object', id: target }, tool);

  const position: MenuEntry[] = [
    // Mejora, bloque 4: para lo que quedó fuera de la página (o se sale de ella).
    { kind: 'action', id: 'traer-pagina', label: t.editor.inspector.bringIntoPage, icon: Maximize, disabled: none, run: () => void bringSelectionIntoPage() },
    sep('t'),
    ...PAGE_POSITIONS.map((value: PagePosition): MenuEntry => ({
      kind: 'action',
      id: `pos-${value}`,
      label: t.contextMenu.positions[value] ?? value,
      disabled: none,
      run: () => positionSelection(value, marginPx),
    })),
    sep('m'),
    { kind: 'heading', id: 'margen', label: t.contextMenu.margin },
    ...MARGINS.map((value): MenuEntry => ({
      kind: 'check',
      id: `margen-${value}`,
      label: value === 0 ? t.contextMenu.marginNone : t.contextMenu.marginOf(value, Math.round((short * value) / 100)),
      checked: margin === value,
      run: () => useContextMenu.setState({ margin: value }),
    })),
    sep('a'),
    { kind: 'heading', id: 'entre', label: t.contextMenu.alignTogether },
    ...ALIGN.map(([mode, key, icon]): MenuEntry => ({ kind: 'action', id: `alinear-${mode}`, label: t.editor.align[key], icon, disabled: readOnly || editable.length < 2, run: () => alignSelection(mode) })),
    { kind: 'action', id: 'repartir-x', label: t.contextMenu.distributeX, icon: AlignHorizontalSpaceAround, disabled: readOnly || editable.length < 3, run: () => distributeSelection('x') },
    { kind: 'action', id: 'repartir-y', label: t.contextMenu.distributeY, icon: AlignVerticalSpaceAround, disabled: readOnly || editable.length < 3, run: () => distributeSelection('y') },
    { kind: 'action', id: 'juntar', label: t.contextMenu.pack, icon: LayoutGrid, disabled: readOnly || editable.length < 2, run: packSelection },
  ];

  // Mejora, bloque 4: un texto solo se puede escribir con el dedo desde aquí o con doble toque.
  const [only] = objects;
  const text = objects.length === 1 && only?.type === 'text' ? only : null;
  const editText: MenuEntry[] = text
    ? [
        { kind: 'action', id: 'editar-texto', label: t.contextMenu.editText, icon: Type, disabled: none, run: () => getEngine()?.editText(text.id) },
        sep('s0'),
      ]
    : [];

  return {
    label: t.contextMenu.objectLabel,
    items: [
      ...editText,
      { kind: 'action', id: 'copiar', label: t.contextMenu.copy, icon: Copy, shortcut: SHORTCUT_LABELS.copy, disabled: editable.length === 0, run: () => void copySelection() },
      { kind: 'action', id: 'cortar', label: t.contextMenu.cut, icon: Scissors, shortcut: SHORTCUT_LABELS.cut, disabled: none, run: cutSelection },
      { kind: 'action', id: 'pegar', label: t.contextMenu.paste, icon: ClipboardPaste, shortcut: SHORTCUT_LABELS.paste, disabled: readOnly || !clipboard, run: pasteClipboard },
      {
        kind: 'action',
        id: 'copiar-estilo',
        label: t.contextMenu.copyStyle,
        icon: Paintbrush,
        shortcut: SHORTCUT_LABELS.copyStyle,
        disabled: editable.length === 0,
        run: () => {
          if (copyStyle()) toastSuccess(t.contextMenu.styleCopied);
        },
      },
      { kind: 'action', id: 'pegar-estilo', label: t.contextMenu.pasteStyle, icon: PaintRoller, shortcut: SHORTCUT_LABELS.pasteStyle, disabled: none || !hasCopiedStyle(), run: () => void pasteStyle() },
      { kind: 'action', id: 'duplicar', label: t.contextMenu.duplicate, icon: CopyPlus, shortcut: SHORTCUT_LABELS.duplicate, disabled: none, run: duplicateSelection },
      { kind: 'action', id: 'eliminar', label: t.contextMenu.delete, icon: Trash2, shortcut: SHORTCUT_LABELS.delete, disabled: none, run: deleteSelection },
      sep('s1'),
      locked
        ? { kind: 'action', id: 'desbloquear', label: t.contextMenu.unlock, icon: LockOpen, shortcut: SHORTCUT_LABELS.lock, disabled: readOnly, run: () => setSelectionLocked(false) }
        : { kind: 'action', id: 'bloquear', label: t.contextMenu.lock, icon: Lock, shortcut: SHORTCUT_LABELS.lock, disabled: readOnly, run: () => setSelectionLocked(true) },
      { kind: 'action', id: 'ocultar', label: t.contextMenu.hide, icon: EyeOff, disabled: none, run: hideSelection },
      { kind: 'action', id: 'agrupar', label: t.contextMenu.group, icon: Group, shortcut: SHORTCUT_LABELS.group, disabled: readOnly || editable.length < 2, run: groupSelection },
      { kind: 'action', id: 'desagrupar', label: t.contextMenu.ungroup, icon: Ungroup, shortcut: SHORTCUT_LABELS.ungroup, disabled: readOnly || !editable.some((object) => object.type === 'group'), run: ungroupSelection },
      {
        kind: 'submenu',
        id: 'orden',
        label: t.contextMenu.order,
        icon: Layers,
        disabled: none,
        items: [
          { kind: 'action', id: 'frente', label: t.contextMenu.front, icon: BringToFront, shortcut: SHORTCUT_LABELS.front, run: () => reorderSelection('front') },
          { kind: 'action', id: 'subir', label: t.contextMenu.forward, shortcut: SHORTCUT_LABELS.forward, run: () => reorderSelection('forward') },
          { kind: 'action', id: 'bajar', label: t.contextMenu.backward, shortcut: SHORTCUT_LABELS.backward, run: () => reorderSelection('backward') },
          { kind: 'action', id: 'fondo', label: t.contextMenu.back, icon: SendToBack, shortcut: SHORTCUT_LABELS.back, run: () => reorderSelection('back') },
        ],
      },
      { kind: 'submenu', id: 'posicion', label: t.contextMenu.position, icon: Move, disabled: none, items: position },
      {
        kind: 'submenu',
        id: 'voltear',
        label: t.contextMenu.flip,
        icon: FlipHorizontal,
        disabled: none || (!flippable('x') && !flippable('y')),
        items: [
          { kind: 'action', id: 'voltear-x', label: t.contextMenu.flipX, icon: FlipHorizontal, disabled: !flippable('x'), run: () => flipSelection('x') },
          { kind: 'action', id: 'voltear-y', label: t.contextMenu.flipY, icon: FlipVertical, disabled: !flippable('y'), run: () => flipSelection('y') },
        ],
      },
      {
        kind: 'submenu',
        id: 'girar',
        label: t.contextMenu.turn,
        icon: RotateCwSquare,
        disabled: none,
        items: [
          { kind: 'action', id: 'girar-derecha', label: t.contextMenu.turnRight, icon: RotateCwSquare, run: () => turnSelection(90) },
          { kind: 'action', id: 'girar-izquierda', label: t.contextMenu.turnLeft, icon: RotateCcwSquare, run: () => turnSelection(-90) },
          { kind: 'action', id: 'girar-180', label: t.contextMenu.turnHalf, run: () => turnSelection(180) },
          { kind: 'action', id: 'enderezar', label: t.contextMenu.straighten, disabled: editable.every((object) => isStraight(object.rotation)), run: () => straightenSelection() },
        ],
      },
      sep('s2'),
      { kind: 'action', id: 'editar-foto', label: t.contextMenu.editPhoto, icon: SlidersHorizontal, disabled: none || !target, run: photo('adjust') },
      { kind: 'action', id: 'borrador', label: t.contextMenu.eraser, icon: Eraser, disabled: none || !target, run: photo('erase') },
      { kind: 'action', id: 'quitar-fondo', label: t.contextMenu.removeBackground, icon: WandSparkles, disabled: none || !target, run: photo('background') },
      // Mejora, bloque 5: la foto como fondo de la página y otra imagen en su lugar.
      {
        kind: 'action',
        id: 'usar-fondo',
        label: t.redes.asBackground,
        icon: Wallpaper,
        disabled: none || !target,
        run: () => {
          if (target && photoToBackground(target)) toastSuccess(t.redes.asBackgroundDone);
        },
      },
      {
        kind: 'action',
        id: 'reemplazar-imagen',
        label: t.redes.replaceImage,
        icon: Replace,
        disabled: none || !replaceable,
        run: () => replaceable && useEditor.setState({ imagePicker: { mode: 'replace', id: replaceable } }),
      },
      {
        kind: 'action',
        id: 'animar',
        label: t.contextMenu.animate,
        icon: Clapperboard,
        disabled: readOnly || nested,
        run: () => useEditor.setState({ panelOpen: true, panelTab: 'animate' }),
      },
      {
        kind: 'action',
        id: 'plantilla',
        label: t.contextMenu.saveTemplate,
        icon: LayoutTemplate,
        disabled: nested,
        run: () => {
          const chosen = new Set(objects.map((object) => object.id));
          void saveAsTemplate({ ...doc, pages: [{ ...page, objects: page.objects.filter((object) => chosen.has(object.id)) }] }, page.id);
        },
      },
    ],
  };
}

/** Lo que se puede enfocar en una lista: todo menos separadores y títulos. */
const focusable = (entries: MenuEntry[]) => entries.filter((entry) => entry.kind !== 'separator' && entry.kind !== 'heading');

interface ListProps {
  label: string;
  entries: MenuEntry[];
  /** Dónde se dibuja: el punto del clic o, en un submenú, junto a su elemento. */
  anchor: { x: number; y: number; from?: DOMRect };
  depth: number;
  onClose: (restoreFocus: boolean) => void;
  /** Solo en submenús: volver al elemento que lo abrió. */
  onBack?: () => void;
  autoFocus: boolean;
}

function itemLabel(entry: MenuEntry): string {
  return entry.kind === 'separator' ? '' : entry.label;
}

/** Elemento «Volver» de un submenú que se abre encima del menú (pantallas angostas). */
const BACK_ID = 'volver';

/** El submenú no cabe a ningún lado de su elemento: se pone encima del menú. */
function stacksOver(from: DOMRect | undefined): boolean {
  if (!from) return false;
  const width = Math.min(MENU_WIDTH, window.innerWidth - 16);
  return from.right - 4 + width > window.innerWidth - 8 && from.left - width + 4 < 8;
}

function MenuList({ label, entries: given, anchor, depth, onClose, onBack, autoFocus }: ListProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number; maxHeight: number } | null>(null);
  const [openSub, setOpenSub] = useState<{ id: string; rect: DOMRect; focus: boolean } | null>(null);
  const itemRefs = useRef(new Map<string, HTMLButtonElement>());
  // Mejora, bloque 3: encima del menú, el submenú lo tapa; con el dedo hace falta una forma de volver.
  const stacked = depth > 0 && onBack !== undefined && stacksOver(anchor.from);
  const entries = useMemo<MenuEntry[]>(
    () => (stacked && onBack ? [{ kind: 'action', id: BACK_ID, label: t.contextMenu.backToMenu, icon: ChevronLeft, run: onBack }, sep('volver-sep'), ...given] : given),
    [stacked, onBack, given],
  );
  const items = useMemo(() => focusable(entries), [entries]);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const width = Math.min(MENU_WIDTH, window.innerWidth - 16);
    const height = element.offsetHeight;
    const maxHeight = window.innerHeight - 16;
    let left = anchor.x;
    let top = anchor.y;
    if (anchor.from) {
      // Submenú: a la derecha si cabe; si no, a la izquierda; si tampoco (pantalla angosta),
      // debajo de su elemento, por encima del menú y algo desplazado para que se note.
      const right = anchor.from.right - 4;
      const leftSide = anchor.from.left - width + 4;
      if (right + width <= window.innerWidth - 8) {
        left = right;
        top = anchor.from.top - 4;
      } else if (leftSide >= 8) {
        left = leftSide;
        top = anchor.from.top - 4;
      } else {
        left = anchor.from.left + 16;
        top = anchor.from.bottom;
      }
    }
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
    top = Math.max(8, Math.min(top, window.innerHeight - Math.min(height, maxHeight) - 8));
    setPlace({ left, top, maxHeight });
  }, [anchor.x, anchor.y, anchor.from]);

  useEffect(() => {
    if (!place || !autoFocus) return;
    const first = items.find((entry) => entry.id !== BACK_ID && !('disabled' in entry && entry.disabled)) ?? items[0];
    if (first) itemRefs.current.get(first.id)?.focus({ preventScroll: true });
  }, [place, autoFocus, items]);

  const focusAt = (index: number) => {
    const entry = items[(index + items.length) % items.length];
    if (entry) itemRefs.current.get(entry.id)?.focus();
  };

  const activate = (entry: MenuEntry, viaKeyboard: boolean) => {
    if (entry.kind === 'separator' || entry.kind === 'heading') return;
    if ('disabled' in entry && entry.disabled) return;
    if (entry.id === BACK_ID && onBack) {
      onBack();
      return;
    }
    if (entry.kind === 'submenu') {
      const button = itemRefs.current.get(entry.id);
      if (button) setOpenSub({ id: entry.id, rect: button.getBoundingClientRect(), focus: viaKeyboard });
      return;
    }
    // Cerrar primero (el foco vuelve) y luego actuar: así un diálogo que abra la acción se queda el foco.
    onClose(true);
    entry.run();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (openSub) return;
    const current = items.findIndex((entry) => itemRefs.current.get(entry.id) === document.activeElement);
    const entry = items[current];
    switch (event.key) {
      case 'ArrowDown':
        focusAt(current + 1);
        break;
      case 'ArrowUp':
        focusAt(current < 0 ? items.length - 1 : current - 1);
        break;
      case 'Home':
        focusAt(0);
        break;
      case 'End':
        focusAt(items.length - 1);
        break;
      case 'ArrowRight':
        if (entry?.kind === 'submenu') activate(entry, true);
        else return;
        break;
      case 'ArrowLeft':
        if (onBack) onBack();
        else return;
        break;
      case 'Enter':
      case ' ':
        if (entry) activate(entry, true);
        break;
      case 'Escape':
        if (onBack) onBack();
        else onClose(true);
        break;
      case 'Tab':
        onClose(false);
        return;
      default: {
        // Letra: salta al siguiente elemento que empieza por ella.
        if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
        const letter = event.key.toLocaleLowerCase('es-MX');
        for (let step = 1; step <= items.length; step += 1) {
          const candidate = items[(current + step + items.length) % items.length];
          if (candidate && itemLabel(candidate).toLocaleLowerCase('es-MX').startsWith(letter)) {
            itemRefs.current.get(candidate.id)?.focus();
            break;
          }
        }
      }
    }
    event.preventDefault();
    event.stopPropagation();
  };

  const sub = openSub ? entries.find((entry) => entry.id === openSub.id) : null;

  return (
    <>
      <div
        ref={ref}
        role="menu"
        aria-label={label}
        aria-orientation="vertical"
        data-menu-contextual={depth === 0 ? 'principal' : 'submenu'}
        onKeyDown={onKeyDown}
        onContextMenu={(event) => event.preventDefault()}
        style={{ left: place?.left ?? -9999, top: place?.top ?? -9999, width: Math.min(MENU_WIDTH, window.innerWidth - 16), maxHeight: place?.maxHeight }}
        className="context-menu animate-pop fixed z-[60] overflow-y-auto border border-accent bg-tint-strong py-1"
      >
        {entries.map((entry) => {
          if (entry.kind === 'separator') return <div key={entry.id} role="separator" className="my-1 border-t border-line" />;
          if (entry.kind === 'heading')
            return (
              <p key={entry.id} role="presentation" className="px-3 pt-1.5 pb-0.5 text-[11px] font-semibold tracking-wide text-highlight uppercase">
                {entry.label}
              </p>
            );
          const disabled = 'disabled' in entry && entry.disabled === true;
          const Icon = entry.icon;
          const isSub = entry.kind === 'submenu';
          const checked = entry.kind === 'check' ? entry.checked : undefined;
          return (
            <button
              key={entry.id}
              ref={(node) => {
                if (node) itemRefs.current.set(entry.id, node);
                else itemRefs.current.delete(entry.id);
              }}
              type="button"
              role={entry.kind === 'check' ? 'menuitemcheckbox' : 'menuitem'}
              tabIndex={-1}
              aria-disabled={disabled || undefined}
              aria-checked={checked}
              aria-haspopup={isSub ? 'menu' : undefined}
              aria-expanded={isSub ? openSub?.id === entry.id : undefined}
              aria-keyshortcuts={entry.kind === 'action' && entry.shortcut ? entry.shortcut.replace(/Mayús/g, 'Shift').replace(/Supr/g, 'Delete').replace(/Intro/g, 'Enter') : undefined}
              data-menu-item={entry.id}
              className={cn(
                'context-menu-item group flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm',
                disabled ? 'cursor-default text-disabled' : 'hover:bg-accent hover:text-on-accent focus-visible:bg-accent focus-visible:text-on-accent',
                openSub?.id === entry.id && 'bg-accent text-on-accent',
              )}
              onPointerEnter={(event) => {
                if (event.pointerType !== 'mouse') return;
                event.currentTarget.focus({ preventScroll: true });
                if (isSub && !disabled) setOpenSub({ id: entry.id, rect: event.currentTarget.getBoundingClientRect(), focus: false });
                else if (openSub) setOpenSub(null);
              }}
              onClick={(event) => activate(entry, event.detail === 0)}
            >
              <span className={cn('flex size-4 flex-none items-center justify-center', !disabled && 'text-highlight group-hover:text-on-accent group-focus-visible:text-on-accent')} aria-hidden>
                {checked !== undefined ? checked ? <Check size={15} /> : null : Icon ? <Icon size={15} /> : null}
              </span>
              <span className="min-w-0 flex-1 truncate">{entry.label}</span>
              {entry.kind === 'action' && entry.shortcut && (
                <kbd className={cn('flex-none font-sans text-xs', disabled ? 'text-disabled' : 'text-muted group-hover:text-on-accent group-focus-visible:text-on-accent')}>{entry.shortcut}</kbd>
              )}
              {isSub && <ChevronRight size={14} aria-hidden className="flex-none" />}
            </button>
          );
        })}
      </div>
      {sub && sub.kind === 'submenu' && openSub && (
        <MenuList
          label={sub.label}
          entries={sub.items}
          anchor={{ x: openSub.rect.right, y: openSub.rect.top, from: openSub.rect }}
          depth={depth + 1}
          autoFocus={openSub.focus}
          onClose={onClose}
          onBack={() => {
            const id = openSub.id;
            setOpenSub(null);
            itemRefs.current.get(id)?.focus();
          }}
        />
      )}
    </>
  );
}

/** El menú, montado en el editor. Se recalcula cada vez que se abre. */
export function ContextMenu() {
  const open = useContextMenu((state) => state.open);
  const x = useContextMenu((state) => state.x);
  const y = useContextMenu((state) => state.y);
  // Recalcular al cambiar el margen (sus casillas) o la selección mientras está abierto.
  const margin = useContextMenu((state) => state.margin);
  const target = useContextMenu((state) => state.target);
  const selection = useEditor((state) => state.selection);
  const doc = useEditor((state) => state.doc);
  const helpers = useSettings((state) => state.editorHelpers);
  const menu = useMemo(() => (open ? buildMenu() : null), [open, margin, selection, doc, helpers, target]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-menu-contextual]')) return;
      closeContextMenu(false);
    };
    const onResize = () => closeContextMenu(false);
    const onScroll = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('[data-menu-contextual]')) return;
      closeContextMenu(false);
    };
    document.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('blur', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('blur', onResize);
    };
  }, [open]);

  if (!open || !menu) return null;
  return createPortal(<MenuList label={menu.label} entries={menu.items} anchor={{ x, y }} depth={0} autoFocus onClose={closeContextMenu} />, document.body) as ReactNode;
}
