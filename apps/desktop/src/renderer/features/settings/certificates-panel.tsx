import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { CertificatesApi } from '../certificates/api.js';
import { ClientCertificates } from '../certificates/certificates-tab.js';
import { OptionsTab } from './options-tab.js';
import type { UseAppSettings } from './use-app-settings.js';

/** Settings > Certificates: the CA certificates options, then the client certificates when the window has them. */
export function CertificatesPanel({
  settings,
  only,
  certificates,
}: {
  readonly settings: UseAppSettings;
  /** The options that match the search of the window; undefined shows every option. */
  readonly only: ReadonlySet<string> | undefined;
  readonly certificates: CertificatesApi | undefined;
}): ReactNode {
  const { t } = useI18n();
  return (
    <>
      <OptionsTab tab="certificates" settings={settings} title={t('appSettings.tab.certificates')} only={only} />
      {certificates === undefined ? null : <ClientCertificates api={certificates} />}
    </>
  );
}
