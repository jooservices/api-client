import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { About, AppSettingsApi } from './api.js';
import { EmbeddedFilesSection } from './embedded-files-section.js';
import { settingsAddons, type TabId } from './copy.js';
import { OptionsTab } from './options-tab.js';
import type { UseAppSettings } from './use-app-settings.js';

export type AboutState = About | 'loading' | 'failed';

function Waiting({ state }: { readonly state: 'loading' | 'failed' }): ReactNode {
  const { t } = useI18n();
  return <p>{state === 'loading' ? t('appSettings.info.loading') : t('appSettings.info.failed')}</p>;
}

/** The Update tab: the version, check now, release notes and the automatic download option. */
function UpdateTab({ about, settings }: { readonly about: AboutState; readonly settings: UseAppSettings }): ReactNode {
  const { t } = useI18n();
  return (
    <section aria-label={t('appSettings.tab.update')}>
      {typeof about === 'string' ? (
        <Waiting state={about} />
      ) : (
        <>
          <p>{t('appSettings.update.currentVersion', { version: about.version })}</p>
          <p>{t('appSettings.about.build', { build: about.build })}</p>
        </>
      )}
      <button type="button" disabled title={t('appSettings.update.checkHint')}>
        {t('appSettings.update.checkNow')}
      </button>
      <h3>{t('appSettings.update.releaseNotes')}</h3>
      <p>{t('appSettings.update.noReleaseNotes')}</p>
      <OptionsTab tab="update" settings={settings} title={t('appSettings.update.optionsTitle')} />
    </section>
  );
}

/** The About tab: version, build, licence notices of the shipped components and the logs folder link. */
function AboutTab({ about, onOpenLogs }: { readonly about: AboutState; readonly onOpenLogs: () => void }): ReactNode {
  const { t } = useI18n();
  if (typeof about === 'string') return <Waiting state={about} />;
  return (
    <section aria-label={t('appSettings.tab.about')}>
      <p>{t('appSettings.about.appVersion', { version: about.version })}</p>
      <p>{t('appSettings.about.build', { build: about.build })}</p>
      <h3>{t('appSettings.about.licenceNotices')}</h3>
      <ul>
        {about.notices.map((notice) => (
          <li key={notice.name}>
            {t('appSettings.about.licenceNotice', {
              name: notice.name,
              version: notice.version,
              licence: notice.licence,
            })}
          </li>
        ))}
      </ul>
      <p>{t('appSettings.about.logsFolder', { path: about.logsFolder })}</p>
      <button type="button" onClick={onOpenLogs}>
        {t('appSettings.about.openLogs')}
      </button>
    </section>
  );
}

/** The Data tab: where the database is and the embedded test data files; import and export arrive with their own story. */
function DataTab({ about, api }: { readonly about: AboutState; readonly api: AppSettingsApi }): ReactNode {
  const { t } = useI18n();
  if (typeof about === 'string') return <Waiting state={about} />;
  return (
    <section aria-label={t('appSettings.tab.data')}>
      <p>{t('appSettings.data.databaseLocation', { path: about.databasePath })}</p>
      <p>{t('appSettings.data.importExportNote')}</p>
      <EmbeddedFilesSection api={api} />
    </section>
  );
}

/** The Add-ons tab: the command line, the browser capture extension and the editor extension, and how to install each. */
function AddonsTab(): ReactNode {
  const { t } = useI18n();
  return (
    <section aria-label={t('appSettings.tab.addons')}>
      <ul>
        {settingsAddons(t).map((addon) => (
          <li key={addon.name}>
            <strong>{addon.name}</strong>
            <p>{addon.how}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The tabs that only show information about the installation: Data, Add-ons, Update and About; nothing for the others. */
export function InfoTab({
  tab,
  about,
  api,
  settings,
}: {
  readonly tab: TabId;
  readonly about: AboutState;
  readonly api: AppSettingsApi;
  readonly settings: UseAppSettings;
}): ReactNode {
  switch (tab) {
    case 'data':
      return <DataTab about={about} api={api} />;
    case 'addons':
      return <AddonsTab />;
    case 'update':
      return <UpdateTab about={about} settings={settings} />;
    case 'about':
      return (
        <AboutTab
          about={about}
          onOpenLogs={() => {
            void api.openLogs();
          }}
        />
      );
    case 'general':
    case 'themes':
    case 'shortcuts':
    case 'certificates':
    case 'proxy':
      return null;
  }
}
