// Campos del video profesional en el panel «Animar» (mejora, bloque 7): efectos de video del clip,
// movimientos listos con fotogramas clave, golpes y ducking de un clip de audio.
import { Activity, Trash2, Wand2, X } from 'lucide-react';
import { useState } from 'react';
import { CLIP_EFFECTS, DEFAULT_DUCK_LEVEL, type AudioClip, type ClipEffect, type ClipEffectType, type DocumentObject } from '../../core/document/model';
import { defaultEffect } from '../../core/video/effects';
import { t } from '../../i18n/es-MX';
import { applyKeyPreset, detectClipBeats, KEY_PRESETS, setAudioBeats, setAudioDuck, setDuckLevel } from '../../state/editor/pro';
import { useEditor } from '../../state/editor/store';
import { setClipEffects, setSpeed } from '../../state/editor/video';
import { prefersReducedMotion } from '../../state/present';
import { toastSuccess } from '../../state/toasts';
import { NumberField, PanelSection, RangeField, SmallSelect } from '../editor/panels/fields';

export function ClipEffectsSection({ object, disabled }: { object: DocumentObject; disabled: boolean }) {
  const effects = object.effects ?? [];
  const [choice, setChoice] = useState('');
  const change = (index: number, patch: Partial<ClipEffect>, key: string) =>
    setClipEffects(
      object.id,
      effects.map((effect, at) => (at === index ? { ...effect, ...patch } : effect)),
      { id: `efecto:${key}:${index}:${object.id}` },
    );
  const add = (type: ClipEffectType) => {
    setClipEffects(object.id, [...effects, defaultEffect(type)]);
    // El ralentí también frena el clip de video (un paso aparte, se deshace por separado).
    if (type === 'slowmo' && object.type === 'video' && (object.speed ?? 1) === 1) setSpeed(object.id, 0.5);
    setChoice('');
  };
  return (
    <PanelSection title={t.pro.effectsTitle}>
      <p className="mb-2 text-xs text-soft">{t.pro.effectsHint}</p>
      <ol className="grid gap-2" aria-label={t.pro.effectsTitle}>
        {effects.map((effect, index) => {
          const name = t.pro.effects[effect.type];
          return (
            <li key={`${effect.type}-${index}`} className="grid grid-cols-2 gap-2 border border-line p-2" data-efecto-clip={effect.type}>
              <p className="col-span-2 flex items-center justify-between text-xs font-semibold">
                {name}
                <button type="button" className="panel-icon" aria-label={t.pro.removeEffect(name)} title={t.pro.removeEffect(name)} disabled={disabled} onClick={() => setClipEffects(object.id, effects.filter((_, at) => at !== index))}>
                  <Trash2 size={14} aria-hidden />
                </button>
              </p>
              <div className="col-span-2">
                <RangeField label={t.pro.intensity} value={effect.intensity} min={0} max={100} suffix=" %" disabled={disabled} onChange={(value) => change(index, { intensity: value }, 'i')} />
              </div>
              <NumberField label={t.pro.effectStart} value={effect.start / 1000} min={0} max={600} digits={2} suffix={t.animation.seconds} disabled={disabled} onCommit={(value) => change(index, { start: Math.round(value * 1000) }, 's')} />
              <NumberField
                label={t.pro.effectLength}
                value={(effect.duration ?? 0) / 1000}
                min={0}
                max={600}
                digits={2}
                suffix={t.animation.seconds}
                disabled={disabled}
                onCommit={(value) => change(index, { duration: value <= 0 ? null : Math.round(value * 1000) }, 'd')}
              />
              {effect.duration === null && <p className="col-span-2 text-xs text-muted">{t.pro.wholeClip}</p>}
              {effect.type === 'slowmo' && <p className="col-span-2 text-xs text-soft">{t.pro.slowmoNote}</p>}
            </li>
          );
        })}
      </ol>
      <div className="mt-2">
        <SmallSelect
          label={t.pro.addEffect}
          value={choice}
          disabled={disabled || effects.length >= 12}
          options={[{ value: '', label: t.pro.chooseEffect }, ...CLIP_EFFECTS.map((type) => ({ value: type, label: t.pro.effects[type] }))]}
          onChange={(value) => value && add(value as ClipEffectType)}
        />
      </div>
      {prefersReducedMotion() && effects.some((effect) => effect.type === 'shake' || effect.type === 'impact') && <p className="mt-2 text-xs text-soft">{t.pro.reducedNote}</p>}
    </PanelSection>
  );
}

export function KeyPresetButtons({ object, disabled }: { object: DocumentObject; disabled: boolean }) {
  return (
    <div className="mb-3" role="group" aria-label={t.pro.keyPresets}>
      <p className="field-label">{t.pro.keyPresets}</p>
      <p className="mb-1 text-xs text-soft">{t.pro.keyPresetsHint}</p>
      <div className="flex flex-wrap gap-1">
        {KEY_PRESETS.map((preset) => (
          <button key={preset} type="button" className="chip" disabled={disabled} onClick={() => applyKeyPreset(object.id, preset)} data-movimiento={preset}>
            <Wand2 size={12} aria-hidden className="mr-1 inline" />
            {t.pro.presets[preset]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AudioProFields({ clip, disabled }: { clip: AudioClip; disabled: boolean }) {
  const level = useEditor((state) => state.doc?.duckLevel ?? DEFAULT_DUCK_LEVEL);
  const [detecting, setDetecting] = useState(false);
  const count = clip.beats?.length ?? 0;
  return (
    <div className="col-span-2 grid gap-2 border-t border-line pt-2" data-audio-pro={clip.id}>
      <label className="flex items-center gap-2 text-xs" title={t.pro.duckHint}>
        <input type="checkbox" className="size-4 accent-accent" checked={Boolean(clip.duck)} disabled={disabled} onChange={(event) => setAudioDuck(clip.id, event.target.checked)} data-ducking-audio="" />
        {t.pro.duck}
      </label>
      {clip.duck && (
        <>
          <p className="text-xs text-soft">{t.pro.duckHint}</p>
          <RangeField label={t.pro.duckLevel} value={Math.round(level * 100)} min={5} max={100} suffix=" %" disabled={disabled} onChange={(value) => setDuckLevel(value / 100, { id: 'nivel-ducking' })} />
        </>
      )}
      <p className="field-label">{t.pro.beats}</p>
      <p className="text-xs text-soft" data-golpes-audio={count}>
        {count > 0 ? t.pro.beatsCount(count) : t.pro.beatsNone}
      </p>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className="panel-action"
          disabled={disabled || detecting}
          onClick={async () => {
            setDetecting(true);
            const found = await detectClipBeats(clip.id);
            setDetecting(false);
            if (found !== null) toastSuccess(found > 0 ? t.pro.detected(found) : t.pro.detectedNone);
          }}
          data-detectar-golpes=""
        >
          <Activity size={15} aria-hidden />
          {detecting ? t.pro.detecting : t.pro.detectBeats}
        </button>
        {count > 0 && (
          <button type="button" className="panel-action" disabled={disabled} onClick={() => setAudioBeats(clip.id, null)}>
            <X size={15} aria-hidden />
            {t.pro.clearBeats}
          </button>
        )}
      </div>
    </div>
  );
}
