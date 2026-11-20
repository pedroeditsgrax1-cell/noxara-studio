// Panel de capas. La primera fila es lo que está más arriba en el diseño. Se reordena
// arrastrando el asa o con botones, que también funcionan con teclado y dedo.
import { Group, Ungroup } from 'lucide-react';
import { useCallback, useRef, useState, type PointerEvent } from 'react';
import { findObject, parentOf } from '../../../core/document/tree';
import { t } from '../../../i18n/es-MX';
import { groupSelection, moveLayer, ungroupSelection } from '../../../state/editor/actions';
import { currentPage, useEditor } from '../../../state/editor/store';
import { cn } from '../../../ui/cn';
import { PanelIconButton } from './fields';
import { LayerRow, type LayerDragStart } from './LayerRow';

const ROW_HEIGHT = 36;

interface DragState {
  id: string;
  parentId: string | null;
  /** Posición en la lista visible, de arriba hacia abajo. */
  over: number;
  from: number;
}

/** Hermanos del objeto que se arrastra, tal como se ven: el de más arriba primero. */
function siblingsSelector(parentId: string | null): string {
  return parentId ? `[data-layer-child="${parentId}"]` : ':scope > [data-layer]';
}

function siblings(parentId: string | null) {
  const objects = currentPage(useEditor.getState())?.objects ?? [];
  if (!parentId) return objects;
  const parent = findObject(objects, parentId);
  return parent?.type === 'group' ? parent.children : [];
}

/** Botones de agrupar: actúan sobre lo elegido, sea de primer nivel o hijos de un grupo. */
function GroupActions() {
  const selection = useEditor((state) => state.selection);
  const canGroup = useEditor((state) => {
    const objects = currentPage(state)?.objects ?? [];
    const parents = new Set(state.selection.map((id) => parentOf(objects, id)?.id ?? null));
    return state.selection.length >= 2 && parents.size === 1;
  });
  const canUngroup = useEditor((state) => {
    const objects = currentPage(state)?.objects ?? [];
    return state.selection.some((id) => findObject(objects, id)?.type === 'group');
  });
  const readOnly = useEditor((state) => state.readOnly);
  if (readOnly) return null;
  return (
    <span className="ml-auto flex items-center">
      <PanelIconButton
        className="layer-icon"
        label={t.editor.layers.group}
        disabled={!canGroup}
        onClick={groupSelection}
      >
        <Group size={14} aria-hidden />
      </PanelIconButton>
      <PanelIconButton className="layer-icon" label={t.editor.layers.ungroup} disabled={!canUngroup} onClick={ungroupSelection}>
        <Ungroup size={14} aria-hidden />
      </PanelIconButton>
      <span className="sr-only">{selection.length < 2 ? t.editor.layers.groupHint : ''}</span>
    </span>
  );
}

export function LayersPanel() {
  const objects = useEditor((state) => currentPage(state)?.objects);
  const selection = useEditor((state) => state.selection);
  const readOnly = useEditor((state) => state.readOnly);
  const listRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const update = useCallback((next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  }, []);

  // Función estable: si cambiara en cada render, memo no evitaría repintar todas las filas.
  const onDragStart: LayerDragStart = useCallback(
    (event, id, parentId) => {
      if (event.button !== 0) return;
      const list = siblings(parentId);
      event.stopPropagation();
      const from = list.length - 1 - list.findIndex((object) => object.id === id);
      event.currentTarget.setPointerCapture(event.pointerId);
      update({ id, parentId, from, over: from });
    },
    [update],
  );

  const onPointerMove = (event: PointerEvent) => {
    const state = dragRef.current;
    const list = listRef.current;
    if (!state || !list) return;
    // Se mide contra las filas reales: la seleccionada es más alta que las demás.
    const rows = [...list.querySelectorAll<HTMLElement>(siblingsSelector(state.parentId))];
    let over = rows.length - 1;
    for (const [index, row] of rows.entries()) {
      if (event.clientY < row.getBoundingClientRect().bottom) {
        over = index;
        break;
      }
    }
    if (over !== state.over) update({ ...state, over });
  };

  const onPointerUp = () => {
    const state = dragRef.current;
    update(null);
    if (!state || state.over === state.from) return;
    moveLayer(state.id, siblings(state.parentId).length - 1 - state.over);
  };

  if (!objects) return null;
  const count = objects.length;
  const display = [...objects].reverse();

  return (
    <section aria-label={t.editor.layers.title} className="flex min-h-0 flex-1 flex-col">
      <h3 className="panel-heading panel-heading-bar flex items-center">
        {t.editor.layers.title}
        <span className="ml-1 font-normal tabular-nums">({count})</span>
        <GroupActions />
      </h3>
      {count === 0 ? (
        <p className="px-3 py-3 text-xs text-soft">{t.editor.layers.empty}</p>
      ) : (
        <div
          ref={listRef}
          role="listbox"
          aria-label={t.editor.layers.title}
          aria-multiselectable
          className="min-h-0 flex-1 overflow-y-auto pb-2"
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => update(null)}
        >
          {display.map((object, position) => (
            <div
              key={object.id}
              role="presentation"
              data-layer={object.id}
              style={{ minHeight: ROW_HEIGHT }}
              className={cn(drag && !drag.parentId && drag.over === position && drag.id !== object.id && 'layer-drop')}
            >
              <LayerRow
                object={object}
                depth={0}
                index={count - 1 - position}
                count={count}
                parentId={null}
                frozen={false}
                selection={selection}
                readOnly={readOnly}
                onDragStart={onDragStart}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
