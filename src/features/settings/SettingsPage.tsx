import { VersionSection } from './VersionSection';
import { APP_VERSION } from '../../core/app-info';
import { UNITS, type Unit } from '../../core/document/units';
import { t } from '../../i18n/es-MX';
import { useData } from '../../state/data';
import { updateSetting, useSettings } from '../../state/settings';
import { toastError, toastSuccess } from '../../state/toasts';
import { PageBody, PageHeader, SectionLabel } from '../../ui/Bits';
import { Button } from '../../ui/Button';
import { SelectField, Toggle } from '../../ui/Field';
import { usePageTitle } from '../../ui/hooks';
import { DesktopAppSection } from '../desktop/DownloadWindows';
import { emptyTrashWithConfirm } from '../projects/actions';
import { BrandLogo } from '../themes/BrandLogo';
import { ThemeOptions } from '../themes/ThemeOptions';
import { AccountSection } from '../../account/AccountSection';
import { AiBridgeSection } from './AiBridgeSection';
import { BackupSection } from './BackupSection';
import { AiModelsSection } from './AiModelsSection';
import { HelpSection } from './HelpSection';
import { StorageSection } from './StorageSection';

async function save(run: () => Promise<void>): Promise<void> {
  try {
    await run();
    toastSuccess(t.settings.saved);
  } catch (error) {
    toastError(error);
  }
}

export function SettingsPage() {
  usePageTitle(t.settings.title);
  const defaultUnit = useSettings((state) => state.defaultUnit);
  const reduceMotion = useSettings((state) => state.reduceMotion);
  const trashed = useData((state) => state.projects.filter((project) => project.trashedAt !== null).length);

  return (
    <PageBody className="max-w-[720px]!">
      <PageHeader title={t.settings.title} />
      <div className="flex flex-col gap-10">
        <AccountSection />

        <section className="flex flex-col gap-5">
          <SectionLabel>{t.settings.general}</SectionLabel>
          <SelectField
            label={t.settings.defaultUnit}
            hint={t.settings.defaultUnitHint}
            value={defaultUnit}
            className="max-w-xs"
            onChange={(event) => void save(() => updateSetting('defaultUnit', event.target.value as Unit))}
          >
            {UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {t.units[unit]}
              </option>
            ))}
          </SelectField>
          <Toggle
            label={t.settings.reduceMotion}
            hint={t.settings.reduceMotionHint}
            checked={reduceMotion}
            onChange={(checked) => void save(() => updateSetting('reduceMotion', checked))}
          />
          <div>
            <p className="text-xs font-medium text-muted">{t.settings.language}</p>
            <p className="mt-1 text-sm">{t.settings.languageValue}</p>
            <p className="mt-0.5 text-xs text-muted">{t.settings.languageHint}</p>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <SectionLabel>{t.theme.title}</SectionLabel>
          <ThemeOptions />
          <p className="text-xs text-muted">{t.theme.onlyInterface}</p>
        </section>

        <StorageSection />

        <BackupSection />

        <AiModelsSection />

        <AiBridgeSection />

        <section>
          <SectionLabel>{t.settings.trash}</SectionLabel>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">{t.settings.trashCount(trashed)}</p>
            <Button
              disabled={trashed === 0}
              title={trashed === 0 ? t.settings.emptyTrashDisabled : undefined}
              onClick={() => void emptyTrashWithConfirm(trashed)}
            >
              {t.settings.emptyTrash}
            </Button>
          </div>
        </section>

        <VersionSection />

        <DesktopAppSection />

        <HelpSection />

        <section>
          <SectionLabel>{t.settings.about}</SectionLabel>
          <BrandLogo className="my-3 w-64" />
          <p className="text-sm">{t.settings.version(APP_VERSION)}</p>
          <p className="mt-1 text-sm text-muted">{t.settings.aboutBody}</p>
        </section>
      </div>
    </PageBody>
  );
}
