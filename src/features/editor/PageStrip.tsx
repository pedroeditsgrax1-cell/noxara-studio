// Panel de páginas (Etapa 8): miniaturas reales para saltar, crear, duplicar, renombrar, borrar y
// reordenar. Se reordena arrastrando con el ratón, con el asa (también con el dedo, sin
// estorbar el desplazamiento de la tira) o con Alt + flechas.
import { useAnimation } from '../../state/animation';
import { Copy, GripVertical, LayoutTemplate, MoreHorizontal, MoveLeft, MoveRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { memo, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { NoxaraDocument, Page } from '../../core/document/model';
import { renderPageSvg } from '../../core/preview/svg';
import { t } from '../../i18n/es-MX';
import { goToPage } from '../../state/editor/actions';
import {
  addBlankPage,
  deletePageById,
  duplicatePageById,
  movePageBy,
  movePageTo,
  renamePageWithPrompt,
} from '../../state/editor/pages';
import { useEditor } from '../../state/editor/store';
import { Thumb } from '../../ui/Bits';
import { cn } from '../../ui/cn';
import { Menu } from '../../ui/Menu';
import { pageAssetHrefs } from '../projects/thumbnails';
import { saveAsTemplate } from '../templates/mine';

const STRIP_SIZE = 160;
/** Distancia que debe recorrer el ratón antes de que un clic se convierta en arrastre. */
const DRAG_THRESHOLD = 6;
const EDGE_SCROLL = 48;

interface DragState {
  id: string;
  from: number;
  /** Hueco donde caería: 0 es antes de la primera, `total` después de la última. */
  over: number;
}

interface PendingDrag {
  id: string;
  from: number;
  x: number;
  y: number;
}

const PageThumb = memo(function PageThumb({ doc, page }: { doc: Pick<NoxaraDocument, 'width' | 'height'>; page: Page }) {
  const [hrefs, setHrefs] = useState<ReadonlyMap<string, string>>();
  useEffect(() => {
    let current = true;
    void pageAssetHrefs(page)
      .catch(() => undefined)
      .then((next) => {
        if (current) setHrefs(next);
      });
    return () => {
      current = false;
    };
  }, [page]);
  const svg = renderPageSvg(doc as NoxaraDocument, page, { maxSize: STRIP_SIZE, assetHrefs: hrefs });
  return <Thumb svg={svg} className="block h-14 w-auto max-w-[120px] object-contain" />;
});

function focusChip(list: HTMLElement | null, pageId: string): void {
  requestAnimationFrame(() => list?.querySelector<HTMLElement>(`[data-page-chip="${pageId}"] .page-chip`)?.focus());
}

export function PageStrip() {
  const doc = useEditor((state) => state.doc);
  const pageId = useEditor((state) => state.pageId);
  const readOnly = useEditor((state) => state.readOnly);
  // Versión 1.2.3: con la línea de tiempo abierta y una sola escena, la tira se esconde (más
  // espacio para el video). Con varias escenas sigue, para moverse entre ellas.
  const timelineOpen = useAnimation((state) => state.open);
  const listRef = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const pending = useRef<PendingDrag | null>(null);
  const suppressClick = useRef(false);
  const [announcement, setAnnouncement] = useState('');

  const update = (next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  // La página actual siempre queda a la vista en la tira.
  useEffect(() => {
    if (!pageId) return;
    const chip = listRef.current?.querySelector<HTMLElement>(`[data-page-chip="${pageId}"]`);
    chip?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [pageId]);

  if (!doc) return null;
  if (timelineOpen && doc.pages.length === 1) return null;
  const total = doc.pages.length;
  const activeIndex = Math.max(0, doc.pages.findIndex((page) => page.id === pageId));

  const slotAt = (clientX: number): number => {
    const chips = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-page-chip]') ?? [])];
    for (const [index, chip] of chips.entries()) {
      const rect = chip.getBoundingClientRect();
      if (clientX < rect.left + rect.width / 2) return index;
    }
    return chips.length;
  };

  const startDrag = (event: PointerEvent<HTMLElement>, id: string, from: number, immediate: boolean) => {
    if (readOnly || event.button !== 0) return;
    // Con el dedo la tira se desplaza: solo el asa arrastra.
    if (!immediate && event.pointerType !== 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (immediate) {
      event.preventDefault();
      update({ id, from, over: from });
    } else {
      pending.current = { id, from, x: event.clientX, y: event.clientY };
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLOListElement>) => {
    const wait = pending.current;
    if (wait && !dragRef.current) {
      if (Math.hypot(event.clientX - wait.x, event.clientY - wait.y) < DRAG_THRESHOLD) return;
      pending.current = null;
      update({ id: wait.id, from: wait.from, over: wait.from });
    }
    const state = dragRef.current;
    const list = listRef.current;
    if (!state || !list) return;
    const box = list.getBoundingClientRect();
    if (event.clientX < box.left + EDGE_SCROLL) list.scrollLeft -= 16;
    else if (event.clientX > box.right - EDGE_SCROLL) list.scrollLeft += 16;
    const over = slotAt(event.clientX);
    if (over !== state.over) update({ ...state, over });
  };

  const finishDrag = () => {
    pending.current = null;
    const state = dragRef.current;
    update(null);
    if (!state) return;
    suppressClick.current = true;
    window.setTimeout(() => {
      suppressClick.current = false;
    }, 0);
    const target = state.over > state.from ? state.over - 1 : state.over;
    if (target !== state.from && movePageTo(state.id, target)) setAnnouncement(t.editor.pages.moved(target + 1));
  };

  const onChipKey = (event: KeyboardEvent<HTMLButtonElement>, page: Page, index: number) => {
    const key = event.key;
    let handled = true;
    if ((key === 'ArrowLeft' || key === 'ArrowRight') && event.altKey) {
      if (!readOnly && movePageBy(page.id, key === 'ArrowLeft' ? -1 : 1)) {
        const target = Math.max(0, Math.min(total - 1, index + (key === 'ArrowLeft' ? -1 : 1)));
        setAnnouncement(t.editor.pages.moved(target + 1));
        focusChip(listRef.current, page.id);
      }
    } else if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End') {
      const target =
        key === 'Home' ? 0 : key === 'End' ? total - 1 : Math.max(0, Math.min(total - 1, index + (key === 'ArrowLeft' ? -1 : 1)));
      const next = doc.pages[target];
      if (next) {
        goToPage(next.id);
        focusChip(listRef.current, next.id);
      }
    } else if ((key === 'Delete' || key === 'Backspace') && !readOnly) {
      deletePageById(page.id);
      const state = useEditor.getState();
      if (state.pageId) focusChip(listRef.current, state.pageId);
    } else if (key === 'F2' && !readOnly) {
      void renamePageWithPrompt(page.id);
    } else if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'd' && !readOnly) {
      duplicatePageById(page.id);
    } else {
      handled = false;
    }
    if (handled) {
      // El teclado de la tira no llega a los atajos del lienzo (Supr borraría objetos).
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const pageMenu = (page: Page, index: number) => [
    { label: t.editor.pages.duplicate, icon: <Copy size={15} aria-hidden />, onSelect: () => duplicatePageById(page.id) },
    { label: t.editor.pages.rename, icon: <Pencil size={15} aria-hidden />, onSelect: () => void renamePageWithPrompt(page.id) },
    ...(index > 0 ? [{ label: t.editor.pages.moveLeft, icon: <MoveLeft size={15} aria-hidden />, onSelect: () => void movePageBy(page.id, -1) }] : []),
    ...(index < total - 1 ? [{ label: t.editor.pages.moveRight, icon: <MoveRight size={15} aria-hidden />, onSelect: () => void movePageBy(page.id, 1) }] : []),
    { label: t.editor.pages.saveTemplate, icon: <LayoutTemplate size={15} aria-hidden />, onSelect: () => void saveAsTemplate(doc, page.id) },
    ...(total > 1 ? [{ label: t.editor.pages.delete, icon: <Trash2 size={15} aria-hidden />, onSelect: () => deletePageById(page.id) }] : []),
  ];

  return (
    <nav aria-label={t.editor.pagesLabel} className="editor-strip flex flex-none items-stretch gap-2 px-2 py-2" data-paginas="">
      <p className="page-strip-counter" aria-hidden>
        {t.editor.pages.counter(activeIndex + 1, total)}
      </p>
      {/* A la izquierda: los avisos aparecen abajo a la derecha y taparían el botón. */}
      {!readOnly && <AddPageButtons />}
      <ol
        ref={listRef}
        aria-describedby="ayuda-paginas"
        className={cn('page-strip-list flex min-w-0 flex-1 items-start gap-2 overflow-x-auto', drag && 'page-strip-dragging')}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={() => {
          pending.current = null;
          update(null);
        }}
      >
        {doc.pages.map((page, index) => {
          const active = page.id === pageId;
          return (
            <li
              key={page.id}
              data-page-chip={page.id}
              className={cn(
                'page-chip-item',
                drag && drag.over === index && drag.id !== page.id && 'page-drop-before',
                drag && drag.over === total && index === total - 1 && 'page-drop-after',
                drag?.id === page.id && 'page-chip-lifted',
              )}
            >
              <button
                type="button"
                aria-label={t.editor.pages.chip(index + 1, page.name, total)}
                aria-current={active ? 'page' : undefined}
                tabIndex={active ? 0 : -1}
                className={cn('page-chip', active && 'page-chip-active')}
                onClick={() => {
                  if (!suppressClick.current) goToPage(page.id);
                }}
                onDoubleClick={() => !readOnly && void renamePageWithPrompt(page.id)}
                onKeyDown={(event) => onChipKey(event, page, index)}
                onPointerDown={(event) => startDrag(event, page.id, index, false)}
              >
                <PageThumb doc={doc} page={page} />
                <span className="page-chip-number">{index + 1}</span>
              </button>
              <span className="page-chip-name" title={page.name}>
                {page.name}
              </span>
              {!readOnly && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={t.editor.pages.dragHandle(index + 1)}
                  title={t.editor.pages.dragHandle(index + 1)}
                  className="page-chip-grip"
                  onPointerDown={(event) => startDrag(event, page.id, index, true)}
                  onClick={(event) => event.preventDefault()}
                >
                  <GripVertical size={13} aria-hidden />
                </button>
              )}
              {active && !readOnly && (
                <span className="page-chip-menu">
                  <Menu
                    label={t.editor.pages.actions(index + 1)}
                    items={pageMenu(page, index)}
                    trigger={<MoreHorizontal size={14} aria-hidden />}
                    triggerClassName="size-7 bg-accent text-on-accent hover:bg-accent-hover hover:text-on-accent-hover"
                  />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p id="ayuda-paginas" className="sr-only">
        {t.editor.pages.hint}
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </nav>
  );
}

function AddPageButtons() {
  return (
    <div className="flex flex-none flex-col gap-1">
      <button type="button" className="page-add" aria-label={t.editor.pages.add} title={t.editor.pages.add} onClick={addBlankPage}>
        <Plus size={18} aria-hidden />
      </button>
      <Menu
        label={t.editor.pages.addMenu}
        items={[
          { label: t.editor.pages.blank, icon: <Plus size={15} aria-hidden />, onSelect: addBlankPage },
          {
            label: t.editor.pages.fromTemplate,
            icon: <LayoutTemplate size={15} aria-hidden />,
            onSelect: () => useEditor.setState({ insertPagesOpen: true }),
          },
        ]}
        trigger={<LayoutTemplate size={15} aria-hidden />}
        triggerClassName="page-add page-add-small"
      />
    </div>
  );
}
