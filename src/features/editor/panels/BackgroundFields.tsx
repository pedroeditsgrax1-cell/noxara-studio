// Fondo de la página. Cada tipo guarda solo lo suyo; cambiar de tipo parte del color actual.
import { ImagePlus } from 'lucide-react';
import { GRADIENT_PRESETS, TEXTURE_DEFAULTS, TILE_DEFAULTS } from '../../../core/document/defaults';
import type { PageBackground } from '../../../core/document/model';
import { PATTERN_IDS, TEXTURE_IDS, patternTile, textureTile, type Tile } from '../../../core/document/patterns';
import { renderTileSvg, svgDataUrl } from '../../../core/preview/svg';
import { t } from '../../../i18n/es-MX';
import { patternNames, textureNames } from '../../../i18n/backgrounds.es-MX';
import { setBackground } from '../../../state/editor/actions';
import { useEditor } from '../../../state/editor/store';
import { cn } from '../../../ui/cn';
import { EditPhotoButton } from '../../photo/EditPhotoButton';
import { ColorField, RangeField, SmallSelect } from './fields';
import { ReadyBackgrounds } from './ReadyBackgrounds';

type Kind = 'solid' | 'linear' | 'pattern' | 'texture' | 'photo' | 'custom';

function kindOf(background: PageBackground): Kind {
  if (background.type === 'image') return background.fit === 'tile' ? 'custom' : 'photo';
  return background.type;
}

function firstColor(background: PageBackground): string {
  if (background.type === 'solid') return background.color;
  if (background.type === 'linear') return background.from;
  return background.type === 'image' ? '#FFFFFF' : background.base;
}

const TILE_SCALE = { min: 25, max: 400 };
const IMAGE_SCALE = { min: 5, max: 100 };
const DEFAULT_LINEAR_TO = GRADIENT_PRESETS[0]?.from ?? TILE_DEFAULTS.color;

interface TileGridProps {
  ids: readonly string[];
  selected: string;
  names: Record<string, string>;
  tile: (id: string) => Tile;
  colors: { color: string; base: string };
  disabled: boolean;
  onPick: (id: string) => void;
}

function TileGrid({ ids, selected, names, tile, colors, disabled, onPick }: TileGridProps) {
  return (
    <div className="grid grid-cols-4 gap-1">
      {ids.map((id) => {
        const name = names[id] ?? id;
        return (
          <button
            key={id}
            type="button"
            aria-label={name}
            aria-pressed={id === selected}
            title={name}
            disabled={disabled}
            className={cn('swatch-tile', id === selected && 'swatch-tile-active')}
            onClick={() => onPick(id)}
          >
            <img src={svgDataUrl(renderTileSvg(tile(id), colors))} alt="" className="block aspect-square w-full" />
          </button>
        );
      })}
    </div>
  );
}

export function BackgroundFields({ background, pageId, disabled }: { background: PageBackground; pageId: string; disabled: boolean }) {
  const key = { id: `fondo:${pageId}` };
  const update = (next: PageBackground) => setBackground(next, key);
  const color = firstColor(background);

  const onKind = (kind: string) => {
    if (kind === 'solid') update({ type: 'solid', color });
    else if (kind === 'linear') update({ type: 'linear', angle: 90, from: color, to: DEFAULT_LINEAR_TO });
    else if (kind === 'pattern') update({ type: 'pattern', pattern: PATTERN_IDS[0], ...TILE_DEFAULTS, base: color, scale: 1 });
    else if (kind === 'texture') update({ type: 'texture', texture: TEXTURE_IDS[0], ...TEXTURE_DEFAULTS, scale: 1 });
    else useEditor.setState({ imagePicker: { mode: 'background', fit: kind === 'custom' ? 'tile' : 'cover' } });
  };

  return (
    <div className="grid gap-2">
      <SmallSelect
        label={t.editor.inspector.backgroundType}
        value={kindOf(background)}
        disabled={disabled}
        options={[
          { value: 'solid', label: t.editor.inspector.solid },
          { value: 'linear', label: t.editor.inspector.gradient },
          { value: 'texture', label: t.editor.inspector.texture },
          { value: 'pattern', label: t.editor.inspector.pattern },
          { value: 'photo', label: t.editor.inspector.photo },
          { value: 'custom', label: t.editor.inspector.custom },
        ]}
        onChange={onKind}
      />
      {background.type === 'solid' && (
        <ColorField
          label={t.editor.inspector.color}
          value={background.color}
          disabled={disabled}
          onChange={(next) => update({ type: 'solid', color: next })}
        />
      )}
      {background.type === 'linear' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <ColorField
              label={t.editor.inspector.from}
              value={background.from}
              disabled={disabled}
              onChange={(from) => update({ ...background, from })}
            />
            <ColorField
              label={t.editor.inspector.to}
              value={background.to}
              disabled={disabled}
              onChange={(to) => update({ ...background, to })}
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-soft">
            <input
              type="checkbox"
              className="accent-highlight"
              checked={background.radial === true}
              disabled={disabled}
              onChange={(event) =>
                update(event.target.checked ? { ...background, radial: true } : { type: 'linear', angle: background.angle, from: background.from, to: background.to })
              }
            />
            {t.editor.inspector.radial}
          </label>
          {!background.radial && (
            <RangeField
              label={t.editor.inspector.angle}
              value={background.angle}
              min={0}
              max={360}
              suffix="°"
              disabled={disabled}
              onChange={(angle) => update({ ...background, angle })}
            />
          )}
          <p className="field-label">{t.editor.inspector.gradientPresets}</p>
          <div className="grid grid-cols-6 gap-1">
            {GRADIENT_PRESETS.map((preset) => (
              <button
                key={`${preset.from}${preset.to}`}
                type="button"
                aria-label={t.editor.inspector.useGradientPreset(preset.from, preset.to)}
                title={t.editor.inspector.useGradientPreset(preset.from, preset.to)}
                disabled={disabled}
                className="swatch-tile h-8"
                style={{ background: `linear-gradient(${preset.angle + 90}deg, ${preset.from}, ${preset.to})` }}
                onClick={() => update({ type: 'linear', ...preset })}
              />
            ))}
          </div>
        </>
      )}
      {background.type === 'pattern' && (
        <>
          <TileGrid
            ids={PATTERN_IDS}
            selected={background.pattern}
            names={patternNames}
            tile={patternTile}
            colors={background}
            disabled={disabled}
            onPick={(pattern) => update({ ...background, pattern })}
          />
          <TileColors background={background} disabled={disabled} update={update} />
        </>
      )}
      {background.type === 'texture' && (
        <>
          <TileGrid
            ids={TEXTURE_IDS}
            selected={background.texture}
            names={textureNames}
            tile={textureTile}
            colors={background}
            disabled={disabled}
            onPick={(texture) => update({ ...background, texture })}
          />
          <TileColors background={background} disabled={disabled} update={update} />
        </>
      )}
      {background.type === 'image' && <ImageBackgroundFields background={background} pageId={pageId} disabled={disabled} update={update} />}
      {/* Versión 1.2.2: fondos, texturas y efectos generados por la app. */}
      <ReadyBackgrounds disabled={disabled} />
    </div>
  );
}

type TileBackground = Extract<PageBackground, { type: 'pattern' | 'texture' }>;

function TileColors({ background, disabled, update }: { background: TileBackground; disabled: boolean; update: (next: PageBackground) => void }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <ColorField
          label={t.editor.inspector.patternColor}
          value={background.color}
          disabled={disabled}
          onChange={(color) => update({ ...background, color })}
        />
        <ColorField
          label={t.editor.inspector.baseColor}
          value={background.base}
          disabled={disabled}
          onChange={(base) => update({ ...background, base })}
        />
      </div>
      <RangeField
        label={t.editor.inspector.tileScale}
        value={background.scale * 100}
        min={TILE_SCALE.min}
        max={TILE_SCALE.max}
        step={5}
        suffix=" %"
        disabled={disabled}
        onChange={(value) => update({ ...background, scale: value / 100 })}
      />
    </>
  );
}

type ImageBackground = Extract<PageBackground, { type: 'image' }>;

function ImageBackgroundFields({
  background,
  pageId,
  disabled,
  update,
}: {
  background: ImageBackground;
  pageId: string;
  disabled: boolean;
  update: (next: PageBackground) => void;
}) {
  const tiled = background.fit === 'tile';
  return (
    <>
      <button
        type="button"
        className="panel-action"
        disabled={disabled}
        onClick={() => useEditor.setState({ imagePicker: { mode: 'background', fit: tiled ? 'tile' : 'cover' } })}
      >
        <ImagePlus size={15} aria-hidden />
        {t.editor.inspector.changeImage}
      </button>
      {tiled ? (
        <>
          <p className="text-xs text-soft">{t.editor.inspector.customHint}</p>
          <RangeField
            label={t.editor.inspector.tileScale}
            value={background.scale * 100}
            min={IMAGE_SCALE.min}
            max={IMAGE_SCALE.max}
            suffix=" %"
            disabled={disabled}
            onChange={(value) => update({ ...background, scale: value / 100 })}
          />
        </>
      ) : (
        <SmallSelect
          label={t.editor.inspector.fit}
          value={background.fit}
          disabled={disabled}
          options={[
            { value: 'cover', label: t.editor.inspector.imageFitCover },
            { value: 'contain', label: t.editor.inspector.imageFitContain },
          ]}
          onChange={(fit) => update({ ...background, fit: fit as 'cover' | 'contain' })}
        />
      )}
      <EditPhotoButton target={{ kind: 'background', pageId }} edit={background.edit} disabled={disabled} />
    </>
  );
}
