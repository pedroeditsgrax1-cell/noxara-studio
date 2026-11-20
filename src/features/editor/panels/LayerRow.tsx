// Una fila del panel de capas. Los hijos de un grupo son filas completas: se eligen, ocultan,
// bloquean, duplican y reordenan igual que el resto.
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Circle,
  Copy,
  Eye,
  EyeOff,
  Film,
  Folder,
  Frame,
  GripVertical,
  Hexagon,
  Image,
  Lock,
  LockOpen,
  Minus,
  Pencil,
  Shapes,
  SlidersHorizontal,
  Square,
  Star,
  Type,
  type LucideIcon,
} from 'lucide-react';
import { memo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { DocumentObject } from '../../../core/document/model';
import { effectiveEdit } from '../../../core/photo/types';
import { t } from '../../../i18n/es-MX';
import {
  duplicateOne,
  patchObject,
  renameObject,
  reorderOne,
  setHidden,
  setLocked,
  setSelection,
} from '../../../state/editor/actions';
import { useEditor } from '../../../state/editor/store';
import { enterPhotoMode } from '../../../state/photo/actions';
import { cn } from '../../../ui/cn';
import { PanelIconButton, RangeField } from './fields';

const TYPE_ICONS: Record<DocumentObject['type'], LucideIcon> = {
  rect: Square,
  ellipse: Circle,
  polygon: Hexagon,
  star: Star,
  line: Minus,
  vector: Shapes,
  frame: Frame,
  text: Type,
  image: Image,
  video: Film,
  group: Folder,
};

function NameEditor({ object, onDone }: { object: DocumentObject; onDone: () => void }) {
  const [draft, setDraft] = useState(object.name);
  return (
    <input
      autoFocus
      aria-label={t.editor.layers.renameLabel}
      value={draft}
      maxLength={200}
      className="panel-input h-7! min-w-0 flex-1"
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onBlur={() => {
        renameObject(object.id, draft);
        onDone();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setDraft(object.name);
          onDone();
        }
        event.stopPropagation();
      }}
    />
  );
}

export type LayerDragStart = (event: PointerEvent<HTMLButtonElement>, id: string, parentId: string | null) => void;

interface LayerRowProps {
  object: DocumentObject;
  depth: number;
  index: number;
  count: number;
  /** Grupo que lo contiene, o `null` en el primer nivel. */
  parentId: string | null;
  /** Bloqueado por sí mismo o por un grupo que lo contiene. */
  frozen: boolean;
  /** Ids elegidos: una fila se pinta sola y sus hijos heredan la lista. */
  selection: readonly string[];
  readOnly: boolean;
  onDragStart: LayerDragStart;
}

export const LayerRow = memo(function LayerRow({
  object,
  depth,
  index,
  count,
  parentId,
  frozen,
  selection,
  readOnly,
  onDragStart,
}: LayerRowProps) {
  const [renaming, setRenaming] = useState(false);
  const [open, setOpen] = useState(false);
  const Icon = TYPE_ICONS[object.type];
  const selected = selection.includes(object.id);
  const single = selection.length === 1;
  const blocked = frozen || object.locked;

  const choose = (additive: boolean) => {
    const current = useEditor.getState().selection;
    if (!additive) setSelection([object.id]);
    else if (current.includes(object.id)) setSelection(current.filter((id) => id !== object.id));
    else setSelection([...current, object.id]);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      choose(event.ctrlKey || event.shiftKey);
    }
    if (event.key === 'F2') setRenaming(true);
  };

  return (
    <>
      <div
        role="option"
        aria-selected={selected}
        tabIndex={0}
        data-row={object.id}
        data-parent={parentId ?? undefined}
        className={cn('layer-row', selected && 'layer-row-active')}
        style={{ paddingLeft: 4 + depth * 14 }}
        onClick={(event) => choose(event.ctrlKey || event.metaKey || event.shiftKey)}
        onDoubleClick={() => !readOnly && setRenaming(true)}
        onKeyDown={onKeyDown}
      >
        {!readOnly ? (
          <button
            type="button"
            aria-label={t.editor.layers.dragHandle(object.name)}
            title={t.editor.layers.dragHint}
            className="layer-grip"
            onPointerDown={(event) => onDragStart(event, object.id, parentId)}
            onClick={(event) => event.stopPropagation()}
          >
            <GripVertical size={14} aria-hidden />
          </button>
        ) : (
          <span className="w-1" />
        )}
        {object.type === 'group' ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? t.editor.layers.collapse : t.editor.layers.expand}
            className="layer-chevron flex-none"
            onClick={(event) => {
              event.stopPropagation();
              setOpen((value) => !value);
            }}
          >
            {open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
          </button>
        ) : null}
        <Icon size={14} aria-hidden className="flex-none" />
        <span className="sr-only">{t.editor.types[object.type]}</span>
        {(object.type === 'image' || object.type === 'frame') && effectiveEdit(object.edit) && (
          <span title={t.photo.edited} className="flex flex-none items-center" data-layer-edited="">
            <SlidersHorizontal size={12} aria-hidden />
            <span className="sr-only">{t.photo.edited}</span>
          </span>
        )}
        {renaming ? (
          <NameEditor object={object} onDone={() => setRenaming(false)} />
        ) : (
          <span className={cn('min-w-0 flex-1 truncate text-xs', !object.visible && 'layer-hidden-name')}>{object.name}</span>
        )}
        {!renaming && (
          <span className="flex flex-none items-center" onClick={(event) => event.stopPropagation()}>
            {selected && !readOnly && (
              <>
                <PanelIconButton className="layer-icon" label={t.editor.layers.rename} onClick={() => setRenaming(true)}>
                  <Pencil size={13} aria-hidden />
                </PanelIconButton>
                {(object.type === 'image' || (object.type === 'frame' && object.src)) && (
                  <PanelIconButton
                    className="layer-icon"
                    label={t.photo.enter}
                    disabled={blocked}
                    onClick={() => enterPhotoMode({ kind: 'object', id: object.id })}
                  >
                    <SlidersHorizontal size={13} aria-hidden />
                  </PanelIconButton>
                )}
                <PanelIconButton
                  className="layer-icon"
                  label={t.editor.layers.duplicate}
                  disabled={blocked}
                  onClick={() => duplicateOne(object.id)}
                >
                  <Copy size={13} aria-hidden />
                </PanelIconButton>
                <PanelIconButton
                  className="layer-icon"
                  label={t.editor.layers.up}
                  disabled={index === count - 1 || frozen}
                  onClick={() => reorderOne(object.id, 'forward')}
                >
                  <ChevronUp size={14} aria-hidden />
                </PanelIconButton>
                <PanelIconButton
                  className="layer-icon"
                  label={t.editor.layers.down}
                  disabled={index === 0 || frozen}
                  onClick={() => reorderOne(object.id, 'backward')}
                >
                  <ChevronDown size={14} aria-hidden />
                </PanelIconButton>
              </>
            )}
            <PanelIconButton
              className="layer-icon"
              label={object.visible ? t.editor.layers.hide : t.editor.layers.show}
              disabled={readOnly}
              onClick={() => setHidden(object.id, !object.visible)}
            >
              {object.visible ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}
            </PanelIconButton>
            <PanelIconButton
              className="layer-icon"
              label={object.locked ? t.editor.layers.unlock : t.editor.layers.lock}
              pressed={object.locked}
              disabled={readOnly}
              onClick={() => setLocked(object.id, !object.locked)}
            >
              {object.locked ? <Lock size={14} aria-hidden /> : <LockOpen size={14} aria-hidden />}
            </PanelIconButton>
          </span>
        )}
      </div>
      {selected && single && (
        <div className="layer-detail">
          <RangeField
            label={t.editor.inspector.opacity}
            value={object.opacity * 100}
            min={0}
            max={100}
            suffix=" %"
            disabled={readOnly || blocked}
            onChange={(value) => patchObject(object.id, { opacity: value / 100 }, { id: `opacidad:${object.id}` })}
          />
        </div>
      )}
      {open &&
        object.type === 'group' &&
        [...object.children].reverse().map((child, childIndex) => (
          <div key={child.id} role="presentation" data-layer-child={object.id}>
            <LayerRow
              object={child}
              depth={depth + 1}
              index={object.children.length - 1 - childIndex}
              count={object.children.length}
              parentId={object.id}
              frozen={blocked}
              selection={selection}
              readOnly={readOnly}
              onDragStart={onDragStart}
            />
          </div>
        ))}
    </>
  );
});
