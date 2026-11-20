// Ajustes de luz, color y detalle, filtros y transparencia, por secciones.
import { RotateCcw } from 'lucide-react';
import { FILTER_IDS } from '../../core/photo/filters';
import { ADJUSTMENT_RANGES, LEVELS_GAP, type AdjustmentKey, type PhotoEdit } from '../../core/photo/types';
import { t } from '../../i18n/es-MX';
import { patchObject } from '../../state/editor/actions';
import { commitEdit, photoKey, setLiveEdit, visibleEdit } from '../../state/photo/actions';
import { resolveTarget, usePhoto } from '../../state/photo/store';
import { currentPage, useEditor } from '../../state/editor/store';
import { useFilterThumbs } from './filterThumbs';
import { cn } from '../../ui/cn';
import { PanelIconButton, PanelSection } from '../editor/panels/fields';
import { PhotoSlider } from './PhotoSlider';

const SECTIONS: readonly { id: keyof typeof t.photo.sections; keys: AdjustmentKey[] }[] = [
  { id: 'light', keys: ['exposure', 'brightness', 'contrast', 'highlights', 'shadows'] },
  { id: 'levels', keys: ['levelsBlack', 'levelsMid', 'levelsWhite', 'fade'] },
  { id: 'color', keys: ['temperature', 'tint', 'hue', 'saturation', 'vibrance'] },
  { id: 'detail', keys: ['blur', 'sharpen', 'vignette'] },
];

/** Los niveles no dejan que el blanco baje del negro. */
function withAdjustment(edit: PhotoEdit, key: AdjustmentKey, value: number): PhotoEdit {
  const adjust = { ...edit.adjust, [key]: value };
  if (key === 'levelsBlack') adjust.levelsWhite = Math.max(adjust.levelsWhite, value + LEVELS_GAP);
  if (key === 'levelsWhite') adjust.levelsBlack = Math.min(adjust.levelsBlack, value - LEVELS_GAP);
  return { ...edit, adjust };
}

function AdjustmentSlider({ name, edit, disabled }: { name: AdjustmentKey; edit: PhotoEdit; disabled: boolean }) {
  const range = ADJUSTMENT_RANGES[name];
  const label = t.photo.adjust[name] ?? name;
  return (
    <PhotoSlider
      label={label}
      value={edit.adjust[name]}
      min={range.min}
      max={range.max}
      neutral={range.neutral}
      suffix={name === 'hue' ? '°' : ''}
      disabled={disabled}
      onLive={(value) => setLiveEdit(withAdjustment(visibleEdit(), name, value))}
      onCommit={(value) => commitEdit(withAdjustment(visibleEdit(), name, value), photoKey(name))}
    />
  );
}

function SectionReset({ keys, edit, label, disabled }: { keys: AdjustmentKey[]; edit: PhotoEdit; label: string; disabled: boolean }) {
  const changed = keys.some((key) => edit.adjust[key] !== ADJUSTMENT_RANGES[key].neutral);
  return (
    <PanelIconButton
      label={t.photo.resetSection(label)}
      className="layer-icon"
      disabled={disabled || !changed}
      onClick={() => {
        const adjust = { ...edit.adjust };
        for (const key of keys) adjust[key] = ADJUSTMENT_RANGES[key].neutral;
        commitEdit({ ...edit, adjust });
      }}
    >
      <RotateCcw size={13} aria-hidden />
    </PanelIconButton>
  );
}

function FilterSection({ edit, disabled }: { edit: PhotoEdit; disabled: boolean }) {
  const active = edit.filter?.id ?? null;
  // Mejora, bloque 5: cada filtro con una miniatura de cómo queda la foto (con sus ajustes).
  const target = usePhoto((state) => state.target);
  const src = useEditor((state) => resolveTarget(state.doc, currentPage(state), target)?.src ?? null);
  const stored = useEditor((state) => resolveTarget(state.doc, currentPage(state), target)?.edit?.adjust ?? null);
  const thumbs = useFilterThumbs(src, stored ?? edit.adjust);
  const choose = (id: string | null) =>
    commitEdit({ ...edit, filter: id ? { id, amount: edit.filter?.amount || 100 } : null });
  return (
    <PanelSection title={t.photo.sections.filters}>
      <div role="group" aria-label={t.photo.filters.label} className="grid grid-cols-3 gap-1" data-filtros-miniatura="">
        {[null, ...FILTER_IDS].map((id) => {
          const name = id ? (t.photo.filters.names[id] ?? id) : t.photo.filters.none;
          const thumb = thumbs.get(id ?? 'ninguno');
          return (
            <button
              key={id ?? 'ninguno'}
              type="button"
              aria-pressed={active === id}
              aria-label={id ? t.photo.filters.choose(name) : name}
              disabled={disabled}
              className={cn('filter-tile', active === id && 'filter-tile-on')}
              onClick={() => choose(id)}
              data-filtro={id ?? 'ninguno'}
            >
              <span className="filter-thumb checker" aria-hidden>
                {thumb && <img src={thumb} alt="" draggable={false} />}
              </span>
              <span className="block truncate">{name}</span>
            </button>
          );
        })}
      </div>
      {edit.filter && (
        <div className="mt-2">
          <PhotoSlider
            label={t.photo.filters.amount}
            value={edit.filter.amount}
            min={0}
            max={100}
            neutral={100}
            suffix="%"
            disabled={disabled}
            onLive={(amount) => {
              const current = visibleEdit();
              if (current.filter) setLiveEdit({ ...current, filter: { ...current.filter, amount } });
            }}
            onCommit={(amount) => {
              const current = visibleEdit();
              if (current.filter) commitEdit({ ...current, filter: { ...current.filter, amount } }, photoKey('filtro'));
            }}
          />
        </div>
      )}
    </PanelSection>
  );
}

function OpacitySection({ objectId, opacity, disabled }: { objectId: string; opacity: number; disabled: boolean }) {
  const live = usePhoto((state) => state.liveOpacity);
  return (
    <PanelSection title={t.photo.sections.transparency}>
      <PhotoSlider
        label={t.photo.opacity}
        value={Math.round((live ?? opacity) * 100)}
        min={0}
        max={100}
        neutral={100}
        suffix="%"
        disabled={disabled}
        onLive={(value) => usePhoto.setState({ liveOpacity: value / 100 })}
        onCommit={(value) => {
          usePhoto.setState({ liveOpacity: null });
          if (value / 100 !== opacity) patchObject(objectId, { opacity: value / 100 }, { id: `opacidad:${objectId}` });
        }}
      />
    </PanelSection>
  );
}

export function AdjustSections({
  edit,
  disabled,
  object,
}: {
  edit: PhotoEdit;
  disabled: boolean;
  object: { id: string; opacity: number } | null;
}) {
  return (
    <>
      <FilterSection edit={edit} disabled={disabled} />
      {SECTIONS.map((section) => {
        const title = t.photo.sections[section.id];
        return (
          <PanelSection key={section.id} title={title} action={<SectionReset keys={section.keys} edit={edit} label={title} disabled={disabled} />}>
            {section.keys.map((key) => (
              <AdjustmentSlider key={key} name={key} edit={edit} disabled={disabled} />
            ))}
          </PanelSection>
        );
      })}
      {object && <OpacitySection objectId={object.id} opacity={object.opacity} disabled={disabled} />}
    </>
  );
}
