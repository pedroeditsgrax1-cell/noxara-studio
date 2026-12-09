// Campos propios de cada tipo de objeto, salvo el texto, que tiene su archivo.
import { adjustFrame } from '../FrameAdjustOverlay';
import { ImagePlus, Move, Sticker, X } from 'lucide-react';
import { openSticker } from '../../sticker/state';
import { DESIGN_DEFAULTS } from '../../../core/document/defaults';
import {
  FRAME_SHAPES,
  type DocumentObject,
  type FrameObject,
  type FrameShape,
  type GradientPaint,
  type ImageObject,
  type LineCap,
  type LineDash,
  type LineObject,
  type Shadow,
  type VectorObject,
} from '../../../core/document/model';
import {
  MAX_INNER_RATIO,
  MAX_POINTS,
  MAX_SIDES,
  MIN_INNER_RATIO,
  MIN_POINTS,
  MIN_SIDES,
  recolorVector,
  vectorColors,
} from '../../../core/document/vector';
import { elementText } from '../../../i18n/elements.es-MX';
import { t } from '../../../i18n/es-MX';
import { clearFrameImage, patchObject } from '../../../state/editor/actions';
import { useEditor } from '../../../state/editor/store';
import { EditPhotoButton } from '../../photo/EditPhotoButton';
import { GradientFields, ShadowFields } from './EffectFields';
import { ColorField, NumberField, PanelSection, RangeField, SmallSelect } from './fields';

const key = (name: string, id: string) => ({ id: `${name}:${id}` });

type ShapeObject = Extract<DocumentObject, { type: 'rect' | 'ellipse' | 'polygon' | 'star' }>;

export function ShapeFields({ object, disabled }: { object: ShapeObject; disabled: boolean }) {
  const patch = (next: Partial<ShapeObject>, step?: string) =>
    patchObject(object.id, next as Partial<DocumentObject>, step ? key(step, object.id) : undefined);
  return (
    <PanelSection title={t.editor.inspector.appearance}>
      <div className="grid gap-2">
        {object.gradient === null && (
          <ColorField
            label={t.editor.inspector.fill}
            value={object.fill}
            disabled={disabled}
            onChange={(fill) => patch({ fill }, 'relleno')}
          />
        )}
        <GradientFields
          value={object.gradient}
          base={object.fill}
          disabled={disabled}
          onChange={(gradient: GradientPaint | null) => patch({ gradient }, 'degradado')}
        />
        <label className="flex items-center gap-2 text-xs text-soft">
          <input
            type="checkbox"
            className="accent-highlight"
            checked={object.stroke !== null}
            disabled={disabled}
            onChange={(event) =>
              patch({
                stroke: event.target.checked ? DESIGN_DEFAULTS.ink : null,
                strokeWidth: object.strokeWidth || DESIGN_DEFAULTS.strokeWidth,
              })
            }
          />
          {t.editor.inspector.stroke}
        </label>
        {object.stroke !== null && (
          <div className="grid grid-cols-[minmax(0,1fr)_80px] gap-2">
            <ColorField
              label={t.editor.inspector.strokeColor}
              value={object.stroke}
              disabled={disabled}
              onChange={(stroke) => patch({ stroke }, 'contorno')}
            />
            <NumberField
              label={t.editor.inspector.strokeWidth}
              value={object.strokeWidth}
              min={0}
              disabled={disabled}
              onCommit={(strokeWidth) => patch({ strokeWidth })}
            />
          </div>
        )}
        {object.type === 'rect' && (
          <NumberField
            label={t.editor.inspector.corners}
            value={object.cornerRadius}
            min={0}
            disabled={disabled}
            onCommit={(cornerRadius) => patch({ cornerRadius })}
          />
        )}
        {object.type === 'polygon' && (
          <RangeField
            label={t.editor.inspector.sides}
            value={object.sides}
            min={MIN_SIDES}
            max={MAX_SIDES}
            disabled={disabled}
            onChange={(sides) => patch({ sides }, 'lados')}
          />
        )}
        {object.type === 'star' && (
          <>
            <RangeField
              label={t.editor.inspector.points}
              value={object.points}
              min={MIN_POINTS}
              max={MAX_POINTS}
              disabled={disabled}
              onChange={(points) => patch({ points }, 'puntas')}
            />
            <RangeField
              label={t.editor.inspector.innerRatio}
              value={Math.round((1 - object.innerRatio) * 100)}
              min={Math.round((1 - MAX_INNER_RATIO) * 100)}
              max={Math.round((1 - MIN_INNER_RATIO) * 100)}
              suffix=" %"
              disabled={disabled}
              onChange={(value) => patch({ innerRatio: 1 - value / 100 }, 'puntas')}
            />
          </>
        )}
      </div>
    </PanelSection>
  );
}

const CAPS: readonly { value: LineCap; label: string }[] = [
  { value: 'none', label: t.editor.inspector.capNone },
  { value: 'arrow', label: t.editor.inspector.capArrow },
  { value: 'triangle', label: t.editor.inspector.capTriangle },
  { value: 'circle', label: t.editor.inspector.capCircle },
];

export function LineFields({ object, disabled }: { object: LineObject; disabled: boolean }) {
  const patch = (next: Partial<LineObject>) => patchObject(object.id, next);
  return (
    <PanelSection title={t.editor.inspector.appearance}>
      <div className="grid gap-2">
        <div className="grid grid-cols-[minmax(0,1fr)_80px] gap-2">
          <ColorField
            label={t.editor.inspector.color}
            value={object.stroke}
            disabled={disabled}
            onChange={(stroke) => patchObject(object.id, { stroke }, key('linea', object.id))}
          />
          <NumberField
            label={t.editor.inspector.strokeWidth}
            value={object.strokeWidth}
            min={1}
            disabled={disabled}
            onCommit={(strokeWidth) => patch({ strokeWidth })}
          />
        </div>
        <SmallSelect
          label={t.editor.inspector.lineStyle}
          value={object.dash}
          disabled={disabled}
          options={[
            { value: 'solid', label: t.editor.inspector.lineSolid },
            { value: 'dashed', label: t.editor.inspector.lineDashed },
            { value: 'dotted', label: t.editor.inspector.lineDotted },
          ]}
          onChange={(dash) => patch({ dash: dash as LineDash })}
        />
        <div className="grid grid-cols-2 gap-2">
          <SmallSelect
            label={t.editor.inspector.startCap}
            value={object.startCap}
            disabled={disabled}
            options={CAPS}
            onChange={(startCap) => patch({ startCap: startCap as LineCap })}
          />
          <SmallSelect
            label={t.editor.inspector.endCap}
            value={object.endCap}
            disabled={disabled}
            options={CAPS}
            onChange={(endCap) => patch({ endCap: endCap as LineCap })}
          />
        </div>
      </div>
    </PanelSection>
  );
}

const MAX_SWATCHES = 12;

/** Cada color del dibujo se cambia en todas las piezas que lo usan. */
export function VectorFields({ object, disabled }: { object: VectorObject; disabled: boolean }) {
  const colors = vectorColors(object).slice(0, MAX_SWATCHES);
  return (
    <PanelSection title={t.editor.inspector.colors}>
      <div className="grid grid-cols-2 gap-2">
        {colors.map((color, index) => (
          <ColorField
            key={index}
            label={`${t.editor.inspector.color} ${index + 1}`}
            value={color}
            disabled={disabled}
            onChange={(next) =>
              patchObject(object.id, { parts: recolorVector(object, color, next) } as Partial<VectorObject>, key('colores', object.id))
            }
          />
        ))}
      </div>
    </PanelSection>
  );
}

function pickImageFor(id: string): void {
  useEditor.setState({ imagePicker: { mode: 'replace', id } });
}

export function ImageFields({ object, disabled }: { object: ImageObject; disabled: boolean }) {
  return (
    <PanelSection title={t.editor.inspector.appearance}>
      <div className="grid gap-2">
        <SmallSelect
          label={t.editor.inspector.fit}
          value={object.fit}
          disabled={disabled}
          options={[
            { value: 'contain', label: t.editor.inspector.fitContain },
            { value: 'cover', label: t.editor.inspector.fitCover },
          ]}
          onChange={(fit) => patchObject(object.id, { fit: fit as 'contain' | 'cover' })}
        />
        <button type="button" className="panel-action" disabled={disabled} onClick={() => pickImageFor(object.id)}>
          <ImagePlus size={15} aria-hidden />
          {t.editor.inspector.replaceImage}
        </button>
        <EditPhotoButton target={{ kind: 'object', id: object.id }} edit={object.edit} disabled={disabled} />
        <button type="button" className="panel-action" disabled={disabled} onClick={() => openSticker(object.id)}>
          <Sticker size={15} aria-hidden />
          Contorno de sticker
        </button>
      </div>
    </PanelSection>
  );
}

export function FrameFields({ object, disabled }: { object: FrameObject; disabled: boolean }) {
  const patch = (next: Partial<FrameObject>, step?: string) => patchObject(object.id, next, step ? key(step, object.id) : undefined);
  return (
    <PanelSection title={t.editor.inspector.appearance}>
      <div className="grid gap-2">
        <SmallSelect
          label={t.editor.inspector.frameShape}
          value={object.shape}
          disabled={disabled}
          options={FRAME_SHAPES.map((shape) => ({ value: shape, label: elementText('frames', shape).name }))}
          onChange={(shape) => patch({ shape: shape as FrameShape })}
        />
        <div className="grid grid-cols-2 gap-1">
          <button type="button" className="panel-action" disabled={disabled} onClick={() => pickImageFor(object.id)}>
            <ImagePlus size={15} aria-hidden />
            {object.src ? t.editor.inspector.changeImage : t.editor.inspector.chooseImage}
          </button>
          <button type="button" className="panel-action" disabled={disabled || !object.src} onClick={() => clearFrameImage(object.id)}>
            <X size={15} aria-hidden />
            {t.editor.inspector.removeImage}
          </button>
        </div>
        <SmallSelect
          label={t.editor.inspector.fit}
          value={object.fit}
          disabled={disabled}
          options={[
            { value: 'cover', label: t.editor.inspector.fitCover },
            { value: 'contain', label: t.editor.inspector.fitContain },
          ]}
          onChange={(fit) => patch({ fit: fit as 'contain' | 'cover' })}
        />
        {object.src && (
          <button type="button" className="panel-action" disabled={disabled} onClick={() => adjustFrame(object.id)} data-acomodar-foto-boton="">
            <Move size={15} aria-hidden />
            Acomodar la foto (mover y agrandar)
          </button>
        )}
        {object.src && <EditPhotoButton target={{ kind: 'object', id: object.id }} edit={object.edit} disabled={disabled} />}
        <ColorField
          label={t.editor.inspector.frameFill}
          value={object.fill}
          disabled={disabled}
          onChange={(fill) => patch({ fill }, 'fondo-marco')}
        />
        <label className="flex items-center gap-2 text-xs text-soft">
          <input
            type="checkbox"
            className="accent-highlight"
            checked={object.stroke !== null}
            disabled={disabled}
            onChange={(event) =>
              patch({
                stroke: event.target.checked ? DESIGN_DEFAULTS.ink : null,
                strokeWidth: object.strokeWidth || DESIGN_DEFAULTS.strokeWidth,
              })
            }
          />
          {t.editor.inspector.stroke}
        </label>
        {object.stroke !== null && (
          <div className="grid grid-cols-[minmax(0,1fr)_80px] gap-2">
            <ColorField
              label={t.editor.inspector.strokeColor}
              value={object.stroke}
              disabled={disabled}
              onChange={(stroke) => patch({ stroke }, 'contorno')}
            />
            <NumberField
              label={t.editor.inspector.strokeWidth}
              value={object.strokeWidth}
              min={0}
              disabled={disabled}
              onCommit={(strokeWidth) => patch({ strokeWidth })}
            />
          </div>
        )}
      </div>
    </PanelSection>
  );
}

export function ShadowSection({ object, disabled }: { object: DocumentObject; disabled: boolean }) {
  return (
    <PanelSection title={t.editor.inspector.shadow}>
      <ShadowFields
        value={object.shadow}
        disabled={disabled}
        onChange={(shadow: Shadow | null) => patchObject(object.id, { shadow }, key('sombra', object.id))}
      />
    </PanelSection>
  );
}
