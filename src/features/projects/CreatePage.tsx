import { useState } from 'react';
import { MODE_SIZE_GROUPS } from '../../core/modes';
import { useAppMode } from '../../state/mode';
import { useNavigate } from 'react-router-dom';
import { presetPixels, SIZE_PRESETS, type SizePreset } from '../../core/document/sizes';
import { t } from '../../i18n/es-MX';
import { PageBody, PageHeader, SectionLabel } from '../../ui/Bits';
import { TextField } from '../../ui/Field';
import { useBusy, usePageTitle } from '../../ui/hooks';
import { MyTemplatesSection } from '../templates/MyTemplates';
import { CustomSizeForm } from './CustomSizeForm';
import { createFromPreset, presetDetail, presetLabel } from './presets';
import { SheetButton } from './SheetButton';

const GROUPS: readonly { id: SizePreset['group']; label: string }[] = [
  { id: 'social', label: t.create.groupSocial },
  { id: 'video', label: t.create.groupVideo },
  { id: 'slides', label: t.create.groupSlides },
  { id: 'paper', label: t.create.groupPaper },
  { id: 'print', label: t.create.groupPrint },
  { id: 'roblox', label: t.create.groupRoblox },
];

export function CreatePage() {
  usePageTitle(t.create.title);
  const navigate = useNavigate();
  const [busy, run] = useBusy();
  // Mejora, bloque 4: el nombre se puede escribir antes de elegir el formato.
  const [name, setName] = useState('');
  // Versión 1.2.3: solo los tamaños del modo en uso, en el orden del modo.
  const mode = useAppMode((state) => state.mode);
  const groups = mode ? MODE_SIZE_GROUPS[mode].map((id) => GROUPS.find((group) => group.id === id)).filter((group) => group !== undefined) : GROUPS;

  return (
    <PageBody>
      <PageHeader title={t.create.title} lead={t.create.lead} />
      <div className="flex flex-col gap-10">
        <TextField
          className="max-w-md"
          label={t.create.presetName}
          hint={t.create.presetNameHint}
          placeholder={t.create.presetNamePlaceholder}
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
          data-nombre-nuevo=""
        />
        <MyTemplatesSection showEmpty={false} className="" />
        {groups.map((group) => (
          <section key={group.id}>
            <SectionLabel>{group.label}</SectionLabel>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-6">
              {SIZE_PRESETS.filter((preset) => preset.group === group.id).map((preset) => (
                <SheetButton
                  key={preset.id}
                  {...presetPixels(preset)}
                  label={presetLabel(preset)}
                  detail={presetDetail(preset)}
                  disabled={busy}
                  onClick={() => void run(() => createFromPreset(preset, navigate, name))}
                />
              ))}
            </div>
          </section>
        ))}
        <section id="personalizado" className="max-w-4xl border-t border-line pt-8">
          <SectionLabel>{t.create.customTitle}</SectionLabel>
          <div className="mt-5">
            <CustomSizeForm />
          </div>
        </section>
      </div>
    </PageBody>
  );
}
