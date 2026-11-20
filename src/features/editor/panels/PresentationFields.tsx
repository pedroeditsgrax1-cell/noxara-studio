// Ajustes de presentación de la página (Etapa 8): transición al llegar, su duración y las notas
// del presentador. Se guardan en el documento y viajan en el .noxara.
import { CopyCheck } from 'lucide-react';
import { useId } from 'react';
import { MAX_NOTES, MAX_TRANSITION_MS, TRANSITION_TYPES, type Page, type TransitionType } from '../../../core/document/model';
import { t } from '../../../i18n/es-MX';
import { applyTransitionToAllPages, setPageNotes, setPageTransition } from '../../../state/editor/pages';
import { PanelSection, RangeField, SmallSelect } from './fields';

const MIN_UI_MS = 200;
const STEP_MS = 100;

export function PresentationFields({ page, pageCount, disabled }: { page: Page; pageCount: number; disabled: boolean }) {
  const notesId = useId();
  const hintId = useId();
  const { transition } = page;
  const names = t.editor.pageSettings.transitionNames;
  return (
    <PanelSection title={t.editor.pageSettings.presentation}>
      <div className="grid gap-2" data-presentacion="">
        <SmallSelect
          label={t.editor.pageSettings.transition}
          value={transition.type}
          disabled={disabled}
          options={TRANSITION_TYPES.map((type) => ({ value: type, label: names[type] ?? type }))}
          onChange={(type) => setPageTransition(page.id, { ...transition, type: type as TransitionType })}
        />
        {transition.type !== 'none' && (
          <RangeField
            label={t.editor.pageSettings.duration}
            value={transition.duration}
            min={MIN_UI_MS}
            max={MAX_TRANSITION_MS}
            step={STEP_MS}
            suffix=" ms"
            disabled={disabled}
            onChange={(duration) => setPageTransition(page.id, { ...transition, duration })}
          />
        )}
        {pageCount > 1 && (
          <button type="button" className="panel-action w-full" disabled={disabled} onClick={applyTransitionToAllPages}>
            <CopyCheck size={15} aria-hidden />
            {t.editor.pageSettings.applyTransitionAll}
          </button>
        )}
        <div>
          <label htmlFor={notesId} className="field-label">
            {t.editor.pageSettings.notes}
          </label>
          <textarea
            id={notesId}
            aria-describedby={hintId}
            value={page.notes}
            maxLength={MAX_NOTES}
            rows={4}
            disabled={disabled}
            className="panel-input h-auto! min-h-20 resize-y py-1.5"
            onChange={(event) => setPageNotes(page.id, event.target.value)}
          />
          <p id={hintId} className="mt-1 text-xs text-soft">
            {t.editor.pageSettings.notesHint}
          </p>
        </div>
      </div>
    </PanelSection>
  );
}
