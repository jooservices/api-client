import type { ReactNode } from 'react';
import type { About } from './api.js';
import { ADDONS } from './copy.js';
import { OptionsTab } from './options-tab.js';
import type { UseAppSettings } from './use-app-settings.js';

export type AboutState = About | 'loading' | 'failed';

function Waiting({ state }: { readonly state: 'loading' | 'failed' }): ReactNode {
  return <p>{state === 'loading' ? 'Loading' : 'This information could not be loaded.'}</p>;
}

/** The Update tab: the version, check now, release notes and the automatic download option. */
export function UpdateTab({
  about,
  settings,
}: {
  readonly about: AboutState;
  readonly settings: UseAppSettings;
}): ReactNode {
  return (
    <section aria-label="Update">
      {typeof about === 'string' ? (
        <Waiting state={about} />
      ) : (
        <>
          <p>Current version: {about.version}</p>
          <p>Build: {about.build}</p>
        </>
      )}
      <button type="button" disabled title="Updates arrive with the release builds">
        Check now
      </button>
      <h3>Release notes</h3>
      <p>No release notes yet: this is a development build.</p>
      <OptionsTab tab="update" settings={settings} title="Update options" />
    </section>
  );
}

/** The About tab: version, build, licence notices of the shipped components and the logs folder link. */
export function AboutTab({
  about,
  onOpenLogs,
}: {
  readonly about: AboutState;
  readonly onOpenLogs: () => void;
}): ReactNode {
  if (typeof about === 'string') return <Waiting state={about} />;
  return (
    <section aria-label="About">
      <p>API Client {about.version}</p>
      <p>Build: {about.build}</p>
      <h3>Licence notices</h3>
      <ul>
        {about.notices.map((notice) => (
          <li key={notice.name}>
            {notice.name} {notice.version}: {notice.licence}
          </li>
        ))}
      </ul>
      <p>Logs folder: {about.logsFolder}</p>
      <button type="button" onClick={onOpenLogs}>
        Open the logs folder
      </button>
    </section>
  );
}

/** The Data tab: where the database is; import and export of data arrive with the import and export story. */
export function DataTab({ about }: { readonly about: AboutState }): ReactNode {
  if (typeof about === 'string') return <Waiting state={about} />;
  return (
    <section aria-label="Data">
      <p>Database location: {about.databasePath}</p>
      <p>Import and export of your data arrive with the import and export settings.</p>
    </section>
  );
}

/** The Add-ons tab: the command line, the browser capture extension and the editor extension, and how to install each. */
export function AddonsTab(): ReactNode {
  return (
    <section aria-label="Add-ons">
      <ul>
        {ADDONS.map((addon) => (
          <li key={addon.name}>
            <strong>{addon.name}</strong>
            <p>{addon.how}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
