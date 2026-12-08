// Cambiar de formato un diseño (mejora, bloque 5): se elige un formato y se crea una copia adaptada
// (proyecto nuevo); el diseño abierto no cambia.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adaptDocument } from '../../core/document/adapt';
import { cloneDocument } from '../../core/document/create';
import { SIZE_PRESETS, presetPixels, type SizePreset } from '../../core/document/sizes';
import { fitName } from '../../core/names';
import { t } from '../../i18n/es-MX';
import { flushNow } from '../../state/editor/session';
import { useEditor } from '../../state/editor/store';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { cn } from '../../ui/cn';
import { formatSize } from '../../ui/format';
import { useBusy } from '../../ui/hooks';
import { createAndOpen } from '../projects/actions';
import { presetDetail, presetLabel } from '../projects/presets';

/** Formatos de pantalla (redes, video y presentaciones): los impresos se adaptan mejor a mano. */
const CHOICES = SIZE_PRESETS.filter((preset) => preset.group !== 'print' && preset.group !== 'paper' && preset.group !== 'roblox');

export async function createAdaptedCopy(preset: SizePreset, navigate: ReturnType<typeof useNavigate>): Promise<void> {
  await flushNow();
  const doc = useEditor.getState().doc;
  if (!doc) return;
  const size = presetPixels(preset);
  const adapted = adaptDocument(doc, {
    kind: preset.kind,
    ...size,
    unit: preset.value.unit,
    dpi: preset.dpi,
    name: fitName(t.redes.format.copyName(doc.name, presetLabel(preset)), doc.name),
  });
  await createAndOpen(cloneDocument(adapted), navigate, t.redes.format.created);
}

export function FormatDialog() {
  const open = useEditor((state) => state.formatOpen);
  const doc = useEditor((state) => state.doc);
  const navigate = useNavigate();
  const [busy, run] = useBusy();
  const [chosen, setChosen] = useState<string | null>(null);
  if (!open || !doc) return null;
  const close = () => {
    setChosen(null);
    useEditor.setState({ formatOpen: false });
  };
  const isCurrent = (preset: SizePreset) => {
    const size = presetPixels(preset);
    return size.width === doc.width && size.height === doc.height;
  };
  const selected = CHOICES.find((preset) => preset.id === chosen) ?? null;
  return (
    <Dialog
      wide
      title={t.redes.format.title}
      onClose={close}
      footer={
        <div className="flex justify-end">
          <Button
            variant="primary"
            disabled={busy || !selected || isCurrent(selected)}
            data-crear-copia-formato=""
            onClick={() =>
              selected &&
              void run(async () => {
                await createAdaptedCopy(selected, navigate);
                close();
              })
            }
          >
            {busy ? t.redes.format.creating : t.redes.format.create}
          </Button>
        </div>
      }
    >
      <p className="text-sm text-soft">{t.redes.format.lead}</p>
      <p className="mt-1 text-xs text-muted">{t.redes.format.current(formatSize(doc.width, doc.height))}</p>
      <fieldset className="mt-3">
        <legend className="field-label">{t.redes.format.choose}</legend>
        <div className="grid gap-1 sm:grid-cols-2" data-formatos-copia="">
          {CHOICES.map((preset) => {
            const current = isCurrent(preset);
            return (
              <label key={preset.id} className={cn('format-choice', chosen === preset.id && 'format-choice-on', current && 'format-choice-current')}>
                <input type="radio" name="formato-copia" value={preset.id} checked={chosen === preset.id} disabled={current} onChange={() => setChosen(preset.id)} className="accent-highlight" data-formato-copia={preset.id} />
                <span className="min-w-0">
                  <span className="block truncate text-sm">{presetLabel(preset)}</span>
                  <span className="block text-xs text-muted">{current ? t.redes.format.same : presetDetail(preset)}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </Dialog>
  );
}
