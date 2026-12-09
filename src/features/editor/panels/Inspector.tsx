// Inspector contextual: la página si no hay selección, un objeto o varios.
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  BringToFront,
  ChevronDown,
  ChevronUp,
  Copy,
  CopyCheck,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  EyeOff,
  Group,
  Hash,
  Link2,
  Lock,
  LockOpen,
  Maximize,
  RotateCcwSquare,
  RotateCwSquare,
  SendToBack,
  Trash2,
  Ungroup,
  Unlink2,
  LayoutGrid,
} from 'lucide-react';
import { useState } from 'react';
import type { AlignMode } from '../../../core/document/align';
import { isOffPage, leavesPage, measureLimits, type MeasureField } from '../../../core/document/measures';
import { canFlip } from '../../../core/document/flip';
import type { DocumentObject } from '../../../core/document/model';
import { isStraight } from '../../../core/document/rotate';
import { pageBoundsOf } from '../../../core/document/position';
import { findObject, isLockedInTree, parentOf } from '../../../core/document/tree';
import { t } from '../../../i18n/es-MX';
import { defaultGeometryOpen, ratioLocked, setRatioLock, useInspector } from '../../../state/editor/inspector';
import { formatDecimal, formatInt } from '../../../ui/format';
import {
  alignSelection,
  bringSelectionIntoPage,
  deleteSelection,
  distributeSelection,
  packSelection,
  duplicateSelection,
  flipSelection,
  groupSelection,
  patchObject,
  reorderSelection,
  setHidden,
  setLocked,
  setMeasure,
  setPageSize,
  straightenSelection,
  turnSelection,
  ungroupSelection,
} from '../../../state/editor/actions';
import { applyBackgroundToAllPages, insertPageNumber } from '../../../state/editor/pages';
import { currentPage, useEditor, useLiveGeometry } from '../../../state/editor/store';
import { BackgroundFields } from './BackgroundFields';
import { PresentationFields } from './PresentationFields';
import { FoldSection, NumberField, PanelIconButton, PanelSection, RangeField } from './fields';
import { FrameFields, ImageFields, LineFields, ShadowSection, ShapeFields, VectorFields } from './ObjectFields';
import { TextFields } from './TextFields';
import { VideoFields } from './VideoFields';
import { FramingFields } from './ClipFields';

const ALIGNMENTS: readonly [AlignMode, keyof typeof t.editor.align, typeof AlignStartVertical][] = [
  ['left', 'left', AlignStartVertical],
  ['center-x', 'centerX', AlignCenterVertical],
  ['right', 'right', AlignEndVertical],
  ['top', 'top', AlignStartHorizontal],
  ['center-y', 'centerY', AlignCenterHorizontal],
  ['bottom', 'bottom', AlignEndHorizontal],
];

function AlignButtons({ disabled, label }: { disabled?: boolean; label: string }) {
  return (
    <PanelSection title={label}>
      <div className="grid grid-cols-6 gap-1">
        {ALIGNMENTS.map(([mode, key, Icon]) => (
          <PanelIconButton key={mode} label={t.editor.align[key]} disabled={disabled} onClick={() => alignSelection(mode)}>
            <Icon size={16} aria-hidden />
          </PanelIconButton>
        ))}
      </div>
    </PanelSection>
  );
}

function PageInspector() {
  const doc = useEditor((state) => state.doc);
  const page = useEditor((state) => currentPage(state));
  const readOnly = useEditor((state) => state.readOnly);
  if (!doc || !page) return null;
  return (
    <>
      <PanelSection title={t.editor.inspector.page}>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label={t.editor.inspector.width}
            value={doc.width}
            digits={0}
            min={16}
            suffix="px"
            disabled={readOnly}
            onCommit={(width) => setPageSize(Math.round(width), doc.height)}
          />
          <NumberField
            label={t.editor.inspector.height}
            value={doc.height}
            digits={0}
            min={16}
            suffix="px"
            disabled={readOnly}
            onCommit={(height) => setPageSize(doc.width, Math.round(height))}
          />
        </div>
      </PanelSection>
      <PanelSection title={t.editor.inspector.background}>
        <BackgroundFields background={page.background} pageId={page.id} disabled={readOnly} />
        {doc.pages.length > 1 && (
          <button type="button" className="panel-action mt-2 w-full" disabled={readOnly} onClick={applyBackgroundToAllPages}>
            <CopyCheck size={15} aria-hidden />
            {t.editor.pageSettings.applyBackgroundAll}
          </button>
        )}
      </PanelSection>
      <PresentationFields page={page} pageCount={doc.pages.length} disabled={readOnly} />
      <PanelSection title={t.editor.pageSettings.document}>
        <button type="button" className="panel-action w-full" disabled={readOnly} onClick={insertPageNumber}>
          <Hash size={15} aria-hidden />
          {t.editor.pageSettings.pageNumber}
        </button>
        <p className="mt-2 text-xs text-soft">{t.editor.pageSettings.pageNumberHint}</p>
      </PanelSection>
    </>
  );
}

/** ¿El objeto quedó fuera de la página (entero o en parte)? */
function usePlacement(object: DocumentObject): 'inside' | 'partly' | 'outside' {
  return useEditor((state) => {
    const page = currentPage(state);
    const bounds = page ? pageBoundsOf(page.objects, object.id) : null;
    if (!state.doc || !bounds) return 'inside';
    if (isOffPage(bounds, state.doc)) return 'outside';
    return leavesPage(bounds, state.doc) ? 'partly' : 'inside';
  });
}

/**
 * Mejora, bloque 4: posición y tamaño plegables, con medidas seguras (límites y aviso), candado
 * de proporción (puesto por omisión en fotos y videos) y «Traer a la página».
 */
function GeometryFields({ object, disabled, nested }: { object: DocumentObject; disabled: boolean; nested: boolean }) {
  const live = useLiveGeometry((state) => state.geometry);
  const doc = useEditor((state) => state.doc);
  const open = useInspector((state) => state.geometryOpen) ?? defaultGeometryOpen();
  const locks = useInspector((state) => state.ratioLocks);
  const locked = ratioLocked(object, locks) && object.type !== 'text';
  const placement = usePlacement(object);
  const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const box = live ?? object;
  const limits = doc ? measureLimits(doc) : null;

  const commit = (field: MeasureField, value: number) => {
    const checked = setMeasure(object.id, field, value, locked && (field === 'width' || field === 'height'));
    if (checked.clamped && checked.limit !== null) {
      setNotice({ id: object.id, text: t.editor.inspector.measureClamped(t.editor.inspector.measureNames[field], formatDecimal(checked.limit)) });
      setRevision((value) => value + 1);
    } else setNotice(null);
  };
  const shown = notice?.id === object.id ? notice.text : null;

  return (
    <FoldSection title={t.editor.inspector.positionAndSize} open={open} onToggle={() => useInspector.setState({ geometryOpen: !open })} data="posicion-tamano">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2" key={revision}>
        <NumberField label="X" value={box.x} disabled={disabled} onCommit={(x) => commit('x', x)} />
        <NumberField label="Y" value={box.y} disabled={disabled} onCommit={(y) => commit('y', y)} />
        <span aria-hidden />
        <NumberField label={t.editor.inspector.width} value={box.width} disabled={disabled} onCommit={(width) => commit('width', width)} />
        <NumberField label={t.editor.inspector.height} value={box.height} disabled={disabled || object.type === 'text'} onCommit={(height) => commit('height', height)} />
        <PanelIconButton
          label={locked ? t.editor.inspector.ratioUnlock : t.editor.inspector.ratioLock}
          pressed={locked}
          disabled={disabled || object.type === 'text'}
          className="mb-0.5"
          onClick={() => setRatioLock(object.id, !locked)}
        >
          {locked ? <Link2 size={15} aria-hidden /> : <Unlink2 size={15} aria-hidden />}
        </PanelIconButton>
        <NumberField
          label={t.editor.inspector.rotation}
          value={box.rotation}
          suffix="°"
          disabled={disabled}
          onCommit={(rotation) => patchObject(object.id, { rotation })}
        />
      </div>
      {/* 1.2.3: girar recto sobre su centro, enderezar y voltear en su mismo lugar. */}
      <div className="mt-2 flex flex-wrap items-center gap-1" data-giro-recto="">
        <PanelIconButton label={t.contextMenu.turnLeft} disabled={disabled} onClick={() => turnSelection(-90)}>
          <RotateCcwSquare size={15} aria-hidden />
        </PanelIconButton>
        <PanelIconButton label={t.contextMenu.turnRight} disabled={disabled} onClick={() => turnSelection(90)}>
          <RotateCwSquare size={15} aria-hidden />
        </PanelIconButton>
        <PanelIconButton label={t.contextMenu.flipX} disabled={disabled || !canFlip(object, 'x')} onClick={() => flipSelection('x')}>
          <FlipHorizontal2 size={15} aria-hidden />
        </PanelIconButton>
        <PanelIconButton label={t.contextMenu.flipY} disabled={disabled || !canFlip(object, 'y')} onClick={() => flipSelection('y')}>
          <FlipVertical2 size={15} aria-hidden />
        </PanelIconButton>
        <button type="button" className="panel-action ml-auto" disabled={disabled || isStraight(box.rotation)} onClick={() => straightenSelection()}>
          {t.editor.inspector.straighten}
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">{t.editor.inspector.straightHint}</p>
      {limits && <p className="mt-2 text-xs text-muted">{t.editor.inspector.measureLimits(formatInt(limits.maxSize))}</p>}
      {shown && (
        <p role="status" className="mt-2 border-l-2 border-highlight pl-2 text-xs text-soft" data-aviso-medida="">
          {shown}
        </p>
      )}
      {!nested && (
        <button type="button" className="panel-action mt-2 w-full" disabled={disabled || placement === 'inside'} onClick={() => bringSelectionIntoPage()} data-traer-pagina="">
          <Maximize size={15} aria-hidden />
          {t.editor.inspector.bringIntoPage}
        </button>
      )}
    </FoldSection>
  );
}

/** Aviso visible arriba del inspector cuando el objeto está fuera de la página. */
function OffPageNotice({ object, disabled }: { object: DocumentObject; disabled: boolean }) {
  const placement = usePlacement(object);
  if (placement !== 'outside') return null;
  return (
    <div role="status" className="mx-3 mt-2 grid gap-2 border-l-2 border-highlight bg-tint-strong p-2 text-xs" data-fuera-pagina="">
      <p>{t.editor.inspector.offPage}</p>
      <button type="button" className="panel-action" disabled={disabled} onClick={() => bringSelectionIntoPage()}>
        <Maximize size={15} aria-hidden />
        {t.editor.inspector.bringIntoPage}
      </button>
    </div>
  );
}

function SelectionActions({ object }: { object: DocumentObject }) {
  return (
    <div className="grid grid-cols-8 gap-0.5 border-b border-tint-strong px-2 py-2">
      <PanelIconButton
        label={object.visible ? t.editor.layers.hide : t.editor.layers.show}
        onClick={() => setHidden(object.id, !object.visible)}
      >
        {object.visible ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}
      </PanelIconButton>
      <PanelIconButton
        label={object.locked ? t.editor.layers.unlock : t.editor.layers.lock}
        pressed={object.locked}
        onClick={() => setLocked(object.id, !object.locked)}
      >
        {object.locked ? <Lock size={16} aria-hidden /> : <LockOpen size={16} aria-hidden />}
      </PanelIconButton>
      <PanelIconButton label={t.editor.actions.duplicate} disabled={object.locked} onClick={duplicateSelection}>
        <Copy size={16} aria-hidden />
      </PanelIconButton>
      <PanelIconButton label={t.editor.actions.front} disabled={object.locked} onClick={() => reorderSelection('front')}>
        <BringToFront size={16} aria-hidden />
      </PanelIconButton>
      <PanelIconButton label={t.editor.actions.forward} disabled={object.locked} onClick={() => reorderSelection('forward')}>
        <ChevronUp size={16} aria-hidden />
      </PanelIconButton>
      <PanelIconButton label={t.editor.actions.backward} disabled={object.locked} onClick={() => reorderSelection('backward')}>
        <ChevronDown size={16} aria-hidden />
      </PanelIconButton>
      <PanelIconButton label={t.editor.actions.back} disabled={object.locked} onClick={() => reorderSelection('back')}>
        <SendToBack size={16} aria-hidden />
      </PanelIconButton>
      <PanelIconButton label={t.editor.actions.delete} disabled={object.locked} onClick={deleteSelection}>
        <Trash2 size={16} aria-hidden />
      </PanelIconButton>
    </div>
  );
}

function ObjectInspector({ object }: { object: DocumentObject }) {
  const readOnly = useEditor((state) => state.readOnly);
  const nested = useEditor((state) => parentOf(currentPage(state)?.objects ?? [], object.id) !== null);
  const locked = useEditor((state) => isLockedInTree(currentPage(state)?.objects ?? [], object.id));
  const disabled = locked || readOnly;
  return (
    <>
      <p className="truncate px-3 pt-3 text-sm font-semibold" title={object.name}>
        {object.name}
        {object.name !== t.editor.types[object.type] && (
          <span className="ml-2 text-xs font-normal text-soft">{t.editor.types[object.type]}</span>
        )}
      </p>
      {!readOnly && <SelectionActions object={object} />}
      {nested && <p className="px-3 pt-2 text-xs text-soft">{t.editor.inspector.groupChildNote}</p>}
      <OffPageNotice object={object} disabled={disabled} />
      {/* Mejora, bloque 4: primero lo que más se usa (relleno, color, tipografía); posición y
          tamaño, plegables, después. */}
      {(object.type === 'rect' || object.type === 'ellipse' || object.type === 'polygon' || object.type === 'star') && (
        <ShapeFields object={object} disabled={disabled} />
      )}
      {object.type === 'line' && <LineFields object={object} disabled={disabled} />}
      {object.type === 'vector' && <VectorFields object={object} disabled={disabled} />}
      {object.type === 'frame' && <FrameFields object={object} disabled={disabled} />}
      {object.type === 'text' && <TextFields object={object} disabled={disabled} />}
      {object.type === 'image' && <ImageFields object={object} disabled={disabled} />}
      <GeometryFields object={object} disabled={disabled} nested={nested} />
      <PanelSection title={t.editor.inspector.opacity}>
        <RangeField
          label={t.editor.inspector.opacity}
          value={object.opacity * 100}
          min={0}
          max={100}
          suffix=" %"
          disabled={disabled}
          onChange={(value) => patchObject(object.id, { opacity: value / 100 }, { id: `opacidad:${object.id}` })}
        />
      </PanelSection>
      {object.type === 'image' && !nested && <FramingFields object={object} disabled={disabled} />}
      {object.type === 'video' && <VideoFields object={object} disabled={disabled} nested={nested} />}
      {object.type !== 'group' && object.type !== 'text' && <ShadowSection object={object} disabled={disabled} />}
      {object.type === 'group' && (
        <PanelSection title={t.editor.inspector.group}>
          <button type="button" className="panel-action" disabled={disabled} onClick={ungroupSelection}>
            <Ungroup size={15} aria-hidden />
            {t.editor.actions.ungroup}
          </button>
        </PanelSection>
      )}
      {!readOnly && !nested && <AlignButtons disabled={disabled} label={t.editor.inspector.alignToPage} />}
    </>
  );
}

function MultiInspector({ objects }: { objects: DocumentObject[] }) {
  const editable = objects.filter((object) => !object.locked);
  const groups = editable.filter((object) => object.type === 'group');
  return (
    <>
      <p className="px-3 pt-3 text-sm font-semibold">{t.editor.inspector.selectedCount(objects.length)}</p>
      <AlignButtons label={t.editor.inspector.alignTogether} />
      <PanelSection title={t.editor.inspector.distribute}>
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            className="panel-action"
            disabled={editable.length < 3}
            onClick={() => distributeSelection('x')}
          >
            <AlignHorizontalSpaceAround size={15} aria-hidden />
            {t.editor.inspector.horizontally}
          </button>
          <button
            type="button"
            className="panel-action"
            disabled={editable.length < 3}
            onClick={() => distributeSelection('y')}
          >
            <AlignVerticalSpaceAround size={15} aria-hidden />
            {t.editor.inspector.vertically}
          </button>
        </div>
        {editable.length < 3 && <p className="mt-2 text-xs text-soft">{t.editor.inspector.distributeHint}</p>}
        <button type="button" className="panel-action mt-2 w-full" disabled={editable.length < 2} onClick={packSelection} title={t.editor.inspector.packHint}>
          <LayoutGrid size={15} aria-hidden />
          {t.editor.inspector.pack}
        </button>
      </PanelSection>
      <PanelSection title={t.editor.inspector.group}>
        <div className="grid grid-cols-2 gap-1">
          <button type="button" className="panel-action" disabled={editable.length < 2} onClick={groupSelection}>
            <Group size={15} aria-hidden />
            {t.editor.actions.group}
          </button>
          <button type="button" className="panel-action" disabled={groups.length === 0} onClick={ungroupSelection}>
            <Ungroup size={15} aria-hidden />
            {t.editor.actions.ungroup}
          </button>
          <button type="button" className="panel-action" onClick={duplicateSelection}>
            <Copy size={15} aria-hidden />
            {t.editor.actions.duplicate}
          </button>
          <button type="button" className="panel-action" onClick={deleteSelection}>
            <Trash2 size={15} aria-hidden />
            {t.editor.actions.delete}
          </button>
        </div>
      </PanelSection>
    </>
  );
}

export function Inspector() {
  const selection = useEditor((state) => state.selection);
  const page = useEditor((state) => currentPage(state));
  const readOnly = useEditor((state) => state.readOnly);
  const objects = selection
    .map((id) => (page ? findObject(page.objects, id) : undefined))
    .filter((object) => object !== undefined);
  const [first] = objects;
  if (!first) return <PageInspector />;
  if (objects.length === 1 || readOnly) return <ObjectInspector object={first} />;
  return <MultiInspector objects={objects} />;
}
