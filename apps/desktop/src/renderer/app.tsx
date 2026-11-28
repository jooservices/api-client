import { createClient, type Invoke } from '@api-client/ipc';
import { AppShell } from '@api-client/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { versionsChannel } from '../shared/channels.js';

export interface AppProps {
  readonly invoke: Invoke;
}

/** The application shell with empty sidebar and workbench; the footer shows the application version. */
export function App({ invoke }: AppProps): ReactNode {
  const [version, setVersion] = useState('');
  useEffect(() => {
    void createClient(invoke)(versionsChannel, {}).then((v) => {
      setVersion(v.app);
    });
  }, [invoke]);
  return (
    <AppShell header="API Client" sidebar={null} workbench={null} footer={version === '' ? '' : `Version ${version}`} />
  );
}
