// Barra flotante junto al objeto elegido (mejora, bloque 5): lo básico de cada tipo sin ir al panel.
// Textos: tipografía, tamaño, color, negrita y alineación. Formas: relleno y borde. Fotos: editar,
// recortar y quitar fondo. Todos: opacidad, duplicar, eliminar y «más» (el menú del clic derecho).
// Se pone encima del objeto; si no cabe, debajo; nunca encima del objeto si hay sitio fuera.
import { AlignCenter, AlignLeft, AlignRight, Bold, Copy, Crop, Droplet, FlipHorizontal2, MoreHorizontal, RotateCwSquare, SlidersHorizontal, Square, Sticker, Trash2, WandSparkles } from 'lucide-react';
import { openSticker } from '../sticker/state';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { objectBounds, rotatePoint, unionBounds } from '../../core/document/bounds';
import { ROTATE_OFFSET } from '../../editor-engine/controls';
import { DESIGN_DEFAULTS } from '../../core/document/defaults';
import type { DocumentObject, TextAlign, TextObject } from '../../core/document/model';
import { findObject, isLockedInTree, topLevelIdOf } from '../../core/document/tree';
import { FONT_CATALOG } from '../../fonts/catalog';
import { rememberColor } from '../../state/recent-colors';
import { t } from '../../i18n/es-MX';
import { useAnimation } from '../../state/animation';
import { useBrand } from '../../state/brand';
import { deleteSelection, duplicateSelection, flipSelection, patchMany, turnSelection, patchObject, patchText, setTextFont } from '../../state/editor/actions';
import { openContextMenu, useContextMenu } from '../../state/editor/context-menu';
import { currentPage, useEditor, useLiveGeometry, useViewport } from '../../state/editor/store';
import { enterPhotoMode } from '../../state/photo/actions';
import { cn } from '../../ui/cn';
import { placeBar, rectVisible, type ScreenRect } from './floating-place';

const ALIGN_ORDER: readonly TextAlign[] = ['left', 'center', 'right'];
const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight } as const;

function BarButton({ label, onClick, children, pressed, data }: { label: string; onClick: (keyboard: boolean) => void; children: ReactNode; pressed?: boolean; data?: string }) {
  return (
    <button type="button" className={cn('float-button', pressed && 'float-button-on')} aria-label={label} aria-pressed={pressed} onClick={(event) => onClick(event.detail === 0)} data-barra-accion={data}>
      {children}
    </button>
  );
}

function ColorButton({ label, value, onChange, data }: { label: string; value: string; onChange: (color: string) => void; data?: string }) {
  const alpha = value.length === 9 ? value.slice(7) : '';
  return (
    <span className="float-color" title={label}>
      <input type="color" aria-label={label} value={value.slice(0, 7).toLowerCase()} onChange={(event) => {
          onChange(`${event.target.value}${alpha}`);
          rememberColor(`${event.target.value}${alpha}`);
        }} data-barra-color={data} />
    </span>
  );
}

function TextTools({ object }: { object: TextObject }) {
  const brandFonts = useBrand((state) => state.kit.fonts);
  const families = [...new Set([object.fontFamily, ...Object.values(brandFonts), ...FONT_CATALOG.map((font) => font.family)])];
  const label = (family: string) => FONT_CATALOG.find((font) => font.family === family)?.label ?? family;
  const [size, setSize] = useState(String(Math.round(object.fontSize)));
  useLayoutEffect(() => setSize(String(Math.round(object.fontSize))), [object.fontSize]);
  const commitSize = () => {
    const value = Number(size.replace(',', '.'));
    if (Number.isFinite(value) && value >= 1 && value <= 10000 && value !== object.fontSize) patchText(object.id, { fontSize: Math.round(value) });
    else setSize(String(Math.round(object.fontSize)));
  };
  const nextAlign = ALIGN_ORDER[(ALIGN_ORDER.indexOf(object.align) + 1) % ALIGN_ORDER.length] as TextAlign;
  const AlignIcon = ALIGN_ICONS[object.align];
  const bold = object.fontWeight >= 600;
  return (
    <>
      <select className="float-select" aria-label={t.redes.bar.font} value={object.fontFamily} onChange={(event) => void setTextFont(object.id, event.target.value)} data-barra-fuente="">
        {families.map((family) => (
          <option key={family} value={family}>
            {label(family)}
          </option>
        ))}
      </select>
      <input
        className="float-number"
        inputMode="numeric"
        aria-label={t.redes.bar.size}
        value={size}
        onChange={(event) => setSize(event.target.value)}
        onBlur={commitSize}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        data-barra-tamano=""
      />
      {object.gradient === null && <ColorButton label={t.redes.bar.color} value={object.color} onChange={(color) => patchText(object.id, { color }, { id: `color:${object.id}` })} data="texto" />}
      <BarButton label={t.redes.bar.bold} pressed={bold} onClick={() => patchText(object.id, { fontWeight: bold ? 400 : 700 })} data="negrita">
        <Bold size={16} aria-hidden />
      </BarButton>
      <BarButton label={t.redes.bar.align(t.redes.bar.aligns[object.align])} onClick={() => patchText(object.id, { align: nextAlign })} data="alinear">
        <AlignIcon size={16} aria-hidden />
      </BarButton>
    </>
  );
}

function ShapeTools({ object }: { object: Extract<DocumentObject, { type: 'rect' | 'ellipse' | 'polygon' | 'star' }> }) {
  const hasBorder = object.stroke !== null && object.strokeWidth > 0;
  return (
    <>
      <ColorButton label={t.redes.bar.fill} value={object.gradient?.from ?? object.fill} onChange={(fill) => patchObject(object.id, { fill, gradient: null } as Partial<DocumentObject>, { id: `relleno:${object.id}` })} data="relleno" />
      <BarButton
        label={t.redes.bar.border}
        pressed={hasBorder}
        onClick={() => patchObject(object.id, (hasBorder ? { stroke: null, strokeWidth: 0 } : { stroke: object.stroke ?? DESIGN_DEFAULTS.ink, strokeWidth: object.strokeWidth || DESIGN_DEFAULTS.strokeWidth }) as Partial<DocumentObject>)}
        data="borde"
      >
        <Square size={16} aria-hidden />
      </BarButton>
      {hasBorder && <ColorButton label={t.redes.bar.borderColor} value={object.stroke ?? DESIGN_DEFAULTS.ink} onChange={(stroke) => patchObject(object.id, { stroke } as Partial<DocumentObject>, { id: `borde:${object.id}` })} data="borde" />}
    </>
  );
}

function PhotoTools({ id, image }: { id: string; image: boolean }) {
  const target = { kind: 'object', id } as const;
  return (
    <>
      <BarButton label={t.redes.bar.editPhoto} onClick={() => enterPhotoMode(target, 'adjust')} data="editar-foto">
        <SlidersHorizontal size={16} aria-hidden />
      </BarButton>
      <BarButton label={t.redes.bar.crop} onClick={() => enterPhotoMode(target, 'crop')} data="recortar">
        <Crop size={16} aria-hidden />
      </BarButton>
      {/* 1.2.3: como en la galería del celular, espejo y girar 90° a un toque, en su mismo lugar. */}
      <BarButton label={t.contextMenu.flipX} onClick={() => flipSelection('x')} data="espejo">
        <FlipHorizontal2 size={16} aria-hidden />
      </BarButton>
      <BarButton label={t.contextMenu.turnRight} onClick={() => turnSelection(90)} data="girar-90">
        <RotateCwSquare size={16} aria-hidden />
      </BarButton>
      <BarButton label={t.redes.bar.removeBackground} onClick={() => enterPhotoMode(target, 'background')} data="quitar-fondo">
        <WandSparkles size={16} aria-hidden />
      </BarButton>
      {image && (
        // Versión 1.2.2: borde blanco y línea de corte alrededor de la figura.
        <BarButton label="Contorno de sticker" onClick={() => openSticker(id)} data="sticker">
          <Sticker size={16} aria-hidden />
        </BarButton>
      )}
    </>
  );
}

function OpacityTool({ objects }: { objects: DocumentObject[] }) {
  const [open, setOpen] = useState(false);
  const value = Math.round((objects[0]?.opacity ?? 1) * 100);
  const [draft, setDraft] = useState(value);
  useLayoutEffect(() => setDraft(value), [value]);
  const commit = (next: number) => patchMany(objects.map((object) => ({ id: object.id, patch: { opacity: next / 100 } })), { id: `opacidad-barra:${objects.map((object) => object.id).join(',')}` });
  return (
    <>
      <BarButton label={t.redes.bar.opacityValue(draft)} pressed={open} onClick={() => setOpen((current) => !current)} data="opacidad">
        <Droplet size={16} aria-hidden />
      </BarButton>
      {open && (
        <input
          type="range"
          min={0}
          max={100}
          value={draft}
          className="float-range accent-highlight"
          aria-label={t.redes.bar.opacity}
          aria-valuetext={`${draft} %`}
          onChange={(event) => {
            const next = Number(event.target.value);
            setDraft(next);
            commit(next);
          }}
          data-barra-opacidad=""
        />
      )}
    </>
  );
}

/** Lo elegido que se puede tocar, su caja en la pantalla (la del grupo si es un hijo) y dónde está el asa de giro. */
function useTarget(): { objects: DocumentObject[]; rect: ScreenRect | null; handle?: { x: number; y: number } } {
  const selection = useEditor((state) => state.selection);
  const page = useEditor((state) => currentPage(state));
  const viewport = useViewport();
  if (!page || selection.length === 0) return { objects: [], rect: null };
  const objects = selection.map((id) => findObject(page.objects, id)).filter((object): object is DocumentObject => object !== undefined && object.visible && !isLockedInTree(page.objects, object.id));
  const tops = [...new Set(objects.map((object) => topLevelIdOf(page.objects, object.id) ?? object.id))].map((id) => findObject(page.objects, id)).filter((object): object is DocumentObject => object !== undefined);
  const bounds = unionBounds(tops.map(objectBounds));
  if (!bounds || objects.length === 0) return { objects, rect: null };
  const { zoom, panX, panY } = viewport;
  const rect = { left: panX + bounds.left * zoom, top: panY + bounds.top * zoom, right: panX + bounds.right * zoom, bottom: panY + bounds.bottom * zoom };
  // Asa de giro: sobre el centro del borde superior del objeto (girado con él); varios, sobre la caja común.
  const [solo] = tops;
  const handle =
    tops.length === 1 && solo
      ? rotatePoint({ x: panX + (solo.x + solo.width / 2) * zoom, y: panY + solo.y * zoom + ROTATE_OFFSET }, { x: panX + (solo.x + solo.width / 2) * zoom, y: panY + (solo.y + solo.height / 2) * zoom }, solo.rotation)
      : { x: (rect.left + rect.right) / 2, y: rect.top + ROTATE_OFFSET };
  return { objects, rect, handle };
}

export function FloatingBar() {
  const readOnly = useEditor((state) => state.readOnly);
  const gesture = useLiveGeometry((state) => state.geometry !== null);
  const previewing = useAnimation((state) => state.open && state.previewing);
  const menuOpen = useContextMenu((state) => state.open);
  const stageWidth = useViewport((state) => state.width);
  const stageHeight = useViewport((state) => state.height);
  const stage = { width: stageWidth, height: stageHeight };
  const { objects, rect, handle } = useTarget();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const visible = !readOnly && !gesture && !previewing && !menuOpen && rect !== null && objects.length > 0 && rectVisible(rect, stage);
  const key = objects.map((object) => object.id).join('|');

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setSize((current) => (current.width === element.offsetWidth && current.height === element.offsetHeight ? current : { width: element.offsetWidth, height: element.offsetHeight }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible, key]);

  if (!visible || !rect) return null;
  const place = size.width > 0 ? placeBar(rect, size, stage, handle) : { left: -9999, top: -9999, side: 'above' as const };
  const [only] = objects;
  const single = objects.length === 1 ? only : undefined;
  const photo = single && (single.type === 'image' || (single.type === 'frame' && single.src)) ? single.id : null;

  // Flechas entre botones (los campos se quedan sus flechas).
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (!(event.target instanceof HTMLButtonElement)) return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>('button, select, input') ?? [])];
    const index = items.indexOf(event.target);
    const next = items[(index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length];
    next?.focus();
    event.preventDefault();
  };

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={t.redes.bar.label}
      className="float-bar"
      style={{ left: place.left, top: place.top, maxWidth: Math.max(120, stage.width - 12) }}
      data-barra-flotante={place.side}
      data-tipo={single?.type ?? 'varios'}
      onKeyDown={onKeyDown}
    >
      {single?.type === 'text' && <TextTools object={single} />}
      {single && (single.type === 'rect' || single.type === 'ellipse' || single.type === 'polygon' || single.type === 'star') && <ShapeTools object={single} />}
      {single?.type === 'line' && <ColorButton label={t.redes.bar.lineColor} value={single.stroke} onChange={(stroke) => patchObject(single.id, { stroke } as Partial<DocumentObject>, { id: `linea:${single.id}` })} data="linea" />}
      {photo && <PhotoTools id={photo} image={single?.type === 'image'} />}
      {single && single.type !== 'group' && <span className="float-sep" aria-hidden />}
      <OpacityTool objects={objects} />
      <BarButton label={t.redes.bar.duplicate} onClick={() => duplicateSelection()} data="duplicar">
        <Copy size={16} aria-hidden />
      </BarButton>
      <BarButton label={t.redes.bar.delete} onClick={() => deleteSelection()} data="eliminar">
        <Trash2 size={16} aria-hidden />
      </BarButton>
      <BarButton
        label={t.redes.bar.more}
        onClick={(keyboard) => {
          const box = ref.current?.getBoundingClientRect();
          if (box) openContextMenu(box.right - 8, box.bottom, keyboard);
        }}
        data="mas"
      >
        <MoreHorizontal size={16} aria-hidden />
      </BarButton>
    </div>
  );
}
