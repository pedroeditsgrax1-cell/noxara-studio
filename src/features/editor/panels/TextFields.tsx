// Todo lo de un texto: tipografía, estilo, curvatura y efectos.
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, List, ListOrdered, Underline, Upload } from 'lucide-react';
import { listKind } from '../../../core/document/text-lists';
import { useEffect, useId, useRef, useState } from 'react';
import { isFontMime } from '../../../core/assets/types';
import { DESIGN_DEFAULTS } from '../../../core/document/defaults';
import { MAX_CURVE } from '../../../core/document/curve';
import {
  PAGE_NUMBER_FORMATS,
  fontAssetIdFrom,
  fontFamilyFor,
  type PageNumberFormat,
  type TextAlign,
  type TextObject,
} from '../../../core/document/model';
import { setPageNumberFormat } from '../../../state/editor/pages';
import { TEXT_EFFECT_IDS } from '../../../core/document/text-effects';
import { FONT_CATALOG, catalogFont } from '../../../fonts/catalog';
import { t } from '../../../i18n/es-MX';
import { useData } from '../../../state/data';
import { applyTextEffect, patchText, setTextFit, setTextFont, toggleTextList } from '../../../state/editor/actions';
import { getAsset } from '../../../storage/assets';
import { importFiles } from '../../library/actions';
import { GradientFields, ShadowFields } from './EffectFields';
import { toggleHighlightWord, wordSpans } from '../../../core/document/text-style';
import { cn } from '../../../ui/cn';
import { ColorField, NumberField, PanelIconButton, PanelSection, RangeField, SmallSelect } from './fields';

const WEIGHTS = [300, 400, 500, 600, 700, 800].map((weight) => ({
  value: String(weight),
  label: t.editor.inspector.weights[weight] ?? String(weight),
}));

const ALIGNS: readonly [TextAlign, string, typeof AlignLeft][] = [
  ['left', t.editor.inspector.alignLeft, AlignLeft],
  ['center', t.editor.inspector.alignCenter, AlignCenter],
  ['right', t.editor.inspector.alignRight, AlignRight],
];

const CATEGORIES = ['sans', 'serif', 'display', 'script', 'mono'] as const;
const BOLD_WEIGHT = 700;
const REGULAR_WEIGHT = 400;

/** Nombre de una fuente importada aunque ya no esté en la lista de la biblioteca. */
function useImportedName(family: string): string | null | undefined {
  const [name, setName] = useState<string | null | undefined>(undefined);
  const assetId = fontAssetIdFrom(family);
  useEffect(() => {
    if (!assetId) return;
    let current = true;
    void getAsset(assetId).then((asset) => {
      if (current) setName(asset?.name ?? null);
    });
    return () => {
      current = false;
    };
  }, [assetId]);
  return assetId ? name : undefined;
}

function FontPicker({ object, disabled }: { object: TextObject; disabled: boolean }) {
  const id = useId();
  const assets = useData((state) => state.assets);
  const mine = assets.filter((asset) => isFontMime(asset.type));
  const importedName = useImportedName(object.fontFamily);
  const known = catalogFont(object.fontFamily) || mine.some((asset) => fontFamilyFor(asset.id) === object.fontFamily);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFiles = async (files: File[]) => {
    const [font] = (await importFiles(files)).filter((asset) => isFontMime(asset.type));
    if (font) await setTextFont(object.id, fontFamilyFor(font.id));
  };

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="field-label">
        {t.editor.inspector.font}
      </label>
      <select
        id={id}
        value={object.fontFamily}
        disabled={disabled}
        className="panel-input"
        onChange={(event) => void setTextFont(object.id, event.target.value)}
      >
        {!known && (
          <option value={object.fontFamily}>
            {fontAssetIdFrom(object.fontFamily) ? (importedName ?? t.editor.inspector.fontMissing) : object.fontFamily}
          </option>
        )}
        {mine.length > 0 && (
          <optgroup label={t.editor.inspector.fontCategories.mine}>
            {mine.map((asset) => (
              <option key={asset.id} value={fontFamilyFor(asset.id)}>
                {asset.name}
              </option>
            ))}
          </optgroup>
        )}
        {CATEGORIES.map((category) => (
          <optgroup key={category} label={t.editor.inspector.fontCategories[category]}>
            {FONT_CATALOG.filter((font) => font.category === category && !font.remote).map((font) => (
              <option key={font.family} value={font.family}>
                {font.label}
              </option>
            ))}
          </optgroup>
        ))}
        {/* Versión 1.2.2: más de 100 fuentes libres que se descargan al usarlas. */}
        {CATEGORIES.map((category) => (
          <optgroup key={`mas-${category}`} label={`Más fuentes · ${t.editor.inspector.fontCategories[category]} (se descargan)`}>
            {FONT_CATALOG.filter((font) => font.category === category && font.remote).map((font) => (
              <option key={font.family} value={font.family}>
                {font.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {importedName === null && <p className="mt-1 text-xs text-soft">{t.editor.inspector.fontMissingHint}</p>}
      <input
        ref={fileRef}
        data-testid="importar-fuente"
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          void onFiles(files);
        }}
      />
      <button type="button" className="panel-link mt-1" disabled={disabled} onClick={() => fileRef.current?.click()}>
        <Upload size={13} aria-hidden />
        {t.editor.inspector.importFont}
      </button>
      <p className="text-xs text-muted">{t.fonts.rights}</p>
    </div>
  );
}

function ContentField({ object, disabled }: { object: TextObject; disabled: boolean }) {
  const [draft, setDraft] = useState(object.text);
  useEffect(() => setDraft(object.text), [object.text]);
  return (
    <div>
      <label className="field-label" htmlFor={`texto-${object.id}`}>
        {t.editor.inspector.content}
      </label>
      <textarea
        id={`texto-${object.id}`}
        value={draft}
        rows={3}
        disabled={disabled}
        className="panel-input h-auto! resize-y py-1"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== object.text && draft.trim() !== '') patchText(object.id, { text: draft });
          else setDraft(object.text);
        }}
      />
      {object.curve !== 0 && <p className="mt-1 text-xs text-soft">{t.editor.inspector.curveHint}</p>}
    </div>
  );
}

export function TextFields({ object, disabled }: { object: TextObject; disabled: boolean }) {
  const set = (patch: Partial<TextObject>, step?: string) =>
    patchText(object.id, patch, step ? { id: `${step}:${object.id}` } : undefined);
  const bold = object.fontWeight >= 600;

  return (
    <>
      {object.pageNumber && (
        <PanelSection title={t.editor.pageNumber.title}>
          <div className="grid gap-2" data-numero-pagina="">
            <p className="text-xs text-soft">{t.editor.pageNumber.note}</p>
            <SmallSelect
              label={t.editor.pageNumber.format}
              value={object.pageNumber}
              disabled={disabled}
              options={PAGE_NUMBER_FORMATS.map((format) => ({ value: format, label: t.editor.pageNumber.formats[format] ?? format }))}
              onChange={(format) => setPageNumberFormat(object.id, format as PageNumberFormat)}
            />
            <button type="button" className="panel-action" disabled={disabled} onClick={() => setPageNumberFormat(object.id, null)}>
              {t.editor.pageNumber.off}
            </button>
          </div>
        </PanelSection>
      )}
      <PanelSection title={t.editor.inspector.text}>
        <div className="grid gap-2">
          <ContentField object={object} disabled={disabled || Boolean(object.pageNumber)} />
          <FontPicker object={object} disabled={disabled} />
          {/* Mejora, bloque 4: color y tamaño junto a la tipografía (lo que más se usa). */}
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
            {object.gradient === null ? (
              <ColorField label={t.editor.inspector.color} value={object.color} disabled={disabled} onChange={(color) => set({ color }, 'color')} />
            ) : (
              <span />
            )}
            <NumberField
              label={t.editor.inspector.fontSize}
              value={object.fontSize}
              min={1}
              max={10000}
              disabled={disabled}
              onCommit={(fontSize) => set({ fontSize })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <SmallSelect
              label={t.editor.inspector.weight}
              value={String(object.fontWeight)}
              disabled={disabled}
              options={
                WEIGHTS.some((weight) => weight.value === String(object.fontWeight))
                  ? WEIGHTS
                  : [...WEIGHTS, { value: String(object.fontWeight), label: String(object.fontWeight) }]
              }
              onChange={(value) => set({ fontWeight: Number(value) })}
            />
            <NumberField
              label={t.editor.inspector.lineHeight}
              value={object.lineHeight}
              min={0.1}
              max={10}
              digits={2}
              disabled={disabled}
              onCommit={(lineHeight) => set({ lineHeight })}
            />
            <NumberField
              label={t.editor.inspector.letterSpacing}
              value={object.letterSpacing}
              disabled={disabled}
              onCommit={(letterSpacing) => set({ letterSpacing })}
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {ALIGNS.map(([align, label, Icon]) => (
              <PanelIconButton
                key={align}
                label={label}
                pressed={object.align === align}
                disabled={disabled}
                onClick={() => set({ align })}
              >
                <Icon size={16} aria-hidden />
              </PanelIconButton>
            ))}
            <PanelIconButton
              label={t.editor.inspector.bold}
              pressed={bold}
              disabled={disabled}
              onClick={() => void setBold(object, !bold)}
            >
              <Bold size={16} aria-hidden />
            </PanelIconButton>
            <PanelIconButton
              label={t.editor.inspector.italic}
              pressed={object.italic}
              disabled={disabled}
              onClick={() => set({ italic: !object.italic })}
            >
              <Italic size={16} aria-hidden />
            </PanelIconButton>
            <PanelIconButton
              label={t.editor.inspector.underline}
              pressed={object.underline}
              disabled={disabled}
              onClick={() => set({ underline: !object.underline })}
            >
              <Underline size={16} aria-hidden />
            </PanelIconButton>
            {/* Versión 1.2.2: listas con viñetas o números. */}
            <PanelIconButton
              label={t.editor.inspector.bullets}
              pressed={listKind(object.text) === 'bullet'}
              disabled={disabled || Boolean(object.pageNumber)}
              onClick={() => toggleTextList(object.id, 'bullet')}
            >
              <List size={16} aria-hidden />
            </PanelIconButton>
            <PanelIconButton
              label={t.editor.inspector.numbers}
              pressed={listKind(object.text) === 'number'}
              disabled={disabled || Boolean(object.pageNumber)}
              onClick={() => toggleTextList(object.id, 'number')}
            >
              <ListOrdered size={16} aria-hidden />
            </PanelIconButton>
          </div>
          {/* Versión 1.2.2: la letra se adapta sola al alto de la caja. */}
          {object.curve === 0 && (
            <div className="grid gap-2">
              <label className="flex items-center gap-2 text-xs text-soft">
                <input
                  type="checkbox"
                  className="accent-highlight"
                  checked={Boolean(object.fitHeight)}
                  disabled={disabled}
                  onChange={(event) => setTextFit(object.id, event.target.checked)}
                />
                {t.editor.inspector.autoFit}
              </label>
              {object.fitHeight ? (
                <NumberField
                  label={t.editor.inspector.fitHeight}
                  value={Math.round(object.fitHeight)}
                  min={8}
                  max={100000}
                  disabled={disabled}
                  onCommit={(height) => setTextFit(object.id, true, height)}
                />
              ) : null}
            </div>
          )}
        </div>
      </PanelSection>

      <PanelSection title={t.editor.inspector.appearance}>
        <div className="grid gap-2">
          <GradientFields
            value={object.gradient}
            base={object.color}
            disabled={disabled}
            onChange={(gradient) => set({ gradient }, 'degradado')}
          />
          <label className="flex items-center gap-2 text-xs text-soft">
            <input
              type="checkbox"
              className="accent-highlight"
              checked={object.stroke !== null}
              disabled={disabled}
              onChange={(event) =>
                set({
                  stroke: event.target.checked ? DESIGN_DEFAULTS.ink : null,
                  strokeWidth: object.strokeWidth || Math.max(1, object.fontSize / 24),
                })
              }
            />
            {t.editor.inspector.textStroke}
          </label>
          {object.stroke !== null && (
            <div className="grid grid-cols-[minmax(0,1fr)_80px] gap-2">
              <ColorField
                label={t.editor.inspector.strokeColor}
                value={object.stroke}
                disabled={disabled}
                onChange={(stroke) => set({ stroke }, 'contorno')}
              />
              <NumberField
                label={t.editor.inspector.strokeWidth}
                value={object.strokeWidth}
                min={0}
                disabled={disabled}
                onCommit={(strokeWidth) => set({ strokeWidth })}
              />
            </div>
          )}
          <ShadowFields value={object.shadow} disabled={disabled} onChange={(shadow) => set({ shadow }, 'sombra')} />
          <BoxAndHighlight object={object} disabled={disabled || object.curve !== 0} set={set} />
          <RangeField
            label={t.editor.inspector.curve}
            value={object.curve}
            min={-MAX_CURVE}
            max={MAX_CURVE}
            disabled={disabled}
            onChange={(curve) => set({ curve }, 'curva')}
          />
        </div>
      </PanelSection>

      <PanelSection title={t.editor.inspector.textEffects}>
        <div className="grid grid-cols-3 gap-1">
          {TEXT_EFFECT_IDS.map((effect) => (
            <button
              key={effect}
              type="button"
              className="panel-action min-w-0"
              disabled={disabled}
              onClick={() => applyTextEffect(object.id, effect)}
            >
              <span className="truncate">{t.editor.inspector.effectName[effect]}</span>
            </button>
          ))}
        </div>
      </PanelSection>
    </>
  );
}

/**
 * Caja de fondo y palabras resaltadas (mejora, bloque 5). Solo en textos rectos: en un texto curvo
 * las letras van sueltas por el arco.
 */
function BoxAndHighlight({ object, disabled, set }: { object: TextObject; disabled: boolean; set: (patch: Partial<TextObject>, step?: string) => void }) {
  const words = wordSpans(object.text);
  const chosen = new Set(object.highlight?.words ?? []);
  return (
    <div className="grid gap-2" data-caja-resaltado="">
      <label className="flex items-center gap-2 text-xs text-soft">
        <input
          type="checkbox"
          className="accent-highlight"
          checked={Boolean(object.box)}
          disabled={disabled}
          onChange={(event) => set({ box: event.target.checked ? { color: DESIGN_DEFAULTS.textBox, padding: 0.3, radius: 0.2 } : null })}
        />
        {t.redes.textBox}
      </label>
      {object.box && (
        <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] gap-2">
          <ColorField label={t.redes.textBoxColor} value={object.box.color} disabled={disabled} onChange={(color) => object.box && set({ box: { ...object.box, color } }, 'caja-color')} />
          <NumberField label={t.redes.textBoxPadding} value={Math.round(object.box.padding * 100)} min={0} max={200} digits={0} suffix="%" disabled={disabled} onCommit={(value) => object.box && set({ box: { ...object.box, padding: value / 100 } })} />
          <NumberField label={t.redes.textBoxRadius} value={Math.round(object.box.radius * 100)} min={0} max={200} digits={0} suffix="%" disabled={disabled} onCommit={(value) => object.box && set({ box: { ...object.box, radius: value / 100 } })} />
        </div>
      )}
      <div>
        <p className="field-label">{t.redes.highlight}</p>
        {words.length === 0 ? (
          <p className="text-xs text-muted">{t.redes.highlightNone}</p>
        ) : (
          <>
            <p className="mb-1 text-xs text-muted">{t.redes.highlightHint}</p>
            <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto" role="group" aria-label={t.redes.highlight}>
              {words.slice(0, 200).map((span) => (
                <button
                  key={span.index}
                  type="button"
                  className={cn('chip max-w-full truncate', chosen.has(span.index) && 'chip-active')}
                  aria-pressed={chosen.has(span.index)}
                  aria-label={t.redes.highlightWord(span.text)}
                  disabled={disabled}
                  data-palabra={span.index}
                  onClick={() => set({ highlight: toggleHighlightWord(object.highlight, span.index, DESIGN_DEFAULTS.highlight) })}
                >
                  {span.text}
                </button>
              ))}
            </div>
          </>
        )}
        {object.highlight && (
          <div className="mt-2">
            <ColorField label={t.redes.highlightColor} value={object.highlight.color} disabled={disabled} onChange={(color) => object.highlight && set({ highlight: { ...object.highlight, color } }, 'resaltado-color')} />
          </div>
        )}
      </div>
    </div>
  );
}

/** El peso cambia de archivo en las fuentes variables: se espera antes de medir. */
async function setBold(object: TextObject, bold: boolean): Promise<void> {
  const fontWeight = bold ? BOLD_WEIGHT : REGULAR_WEIGHT;
  patchText(object.id, { fontWeight });
}
