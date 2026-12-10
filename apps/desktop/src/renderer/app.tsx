import type { Invoke } from '@api-client/ipc';
import { ThemeProvider } from '@api-client/ui';
import { useMachine } from '@xstate/react';
import { useEffect, useMemo, type ReactNode } from 'react';
import { localEngine, type Engine } from './features/response/engine.js';
import { createProfilesApi } from './features/profiles/api.js';
import { createManageApi } from './features/profiles/manage-api.js';
import { createMethodsApi } from './features/request/api.js';
import { createCollectionsApi } from './features/collections/api.js';
import { createWorkspacesApi } from './features/workspaces/api.js';
import { createSavedApi } from './features/request/saved-api.js';
import { createExecutionApi } from './features/request/execution-api.js';
import { createChangelogApi } from './features/changelog/api.js';
import { createSnippetApi } from './features/code/api.js';
import { createHomeApi } from './features/home/api.js';
import { createSearchApi } from './features/search/api.js';
import { createConsoleApi } from './features/console/api.js';
import { createCertificatesApi } from './features/certificates/api.js';
import { createProxyApi } from './features/proxy/api.js';
import { createCookiesApi } from './features/cookies/api.js';
import { createExamplesApi } from './features/examples/api.js';
import { createHistoryApi } from './features/history/api.js';
import { createAuthApi } from './features/auth/api.js';
import { createPresetsApi } from './features/request/presets-api.js';
import { createEnvironmentsApi } from './features/environments/api.js';
import { createVariablesApi } from './features/variables/api.js';
import { createAppSettingsApi } from './features/settings/api.js';
import { useAppearance, useTheme } from './features/settings/use-theme.js';
import { createSessionApi } from './features/start/api.js';
import { createSessionMachine } from './features/start/machine.js';
import { Flow } from './features/start/flow.js';
import { Workbench } from './features/start/workbench.js';

export interface Bridge {
  readonly invoke: Invoke;
  readonly onCloseRequested: (listener: () => void) => () => void;
  readonly onAppearanceChanged?: (listener: (appearance: unknown) => void) => () => void;
  readonly onExecutionEvent?: (listener: (message: unknown) => void) => () => void;
}

/** The window: start screen, recovery prompt or the workbench of the session. */
export function App({
  bridge,
  engine = localEngine,
}: {
  readonly bridge: Bridge;
  /** Formats and filters bodies; the window passes one that runs in a worker. */
  readonly engine?: Engine;
}): ReactNode {
  const profiles = useMemo(() => createProfilesApi(bridge.invoke), [bridge]);
  const manage = useMemo(() => createManageApi(bridge.invoke), [bridge]);
  const methods = useMemo(() => createMethodsApi(bridge.invoke), [bridge]);
  const workspaces = useMemo(() => createWorkspacesApi(bridge.invoke), [bridge]);
  const execution = useMemo(() => createExecutionApi(bridge), [bridge]);
  const presets = useMemo(() => createPresetsApi(bridge.invoke), [bridge]);
  const auth = useMemo(() => createAuthApi(bridge.invoke), [bridge]);
  const variables = useMemo(() => createVariablesApi(bridge.invoke), [bridge]);
  const appSettings = useMemo(() => createAppSettingsApi(bridge.invoke), [bridge]);
  const environments = useMemo(() => createEnvironmentsApi(bridge.invoke), [bridge]);
  const history = useMemo(() => createHistoryApi(bridge.invoke), [bridge]);
  const requestConsole = useMemo(() => createConsoleApi(bridge.invoke), [bridge]);
  const cookies = useMemo(() => createCookiesApi(bridge.invoke), [bridge]);
  const certificates = useMemo(() => createCertificatesApi(bridge.invoke), [bridge]);
  const proxy = useMemo(() => createProxyApi(bridge.invoke), [bridge]);
  const changelog = useMemo(() => createChangelogApi(bridge.invoke), [bridge]);
  const snippets = useMemo(() => createSnippetApi(bridge.invoke), [bridge]);
  const home = useMemo(() => createHomeApi(bridge.invoke), [bridge]);
  const search = useMemo(() => createSearchApi(bridge.invoke), [bridge]);
  const collections = useMemo(() => createCollectionsApi(bridge.invoke), [bridge]);
  const saved = useMemo(() => createSavedApi(bridge.invoke), [bridge]);
  const examples = useMemo(() => createExamplesApi(bridge.invoke), [bridge]);
  const session = useMemo(() => createSessionApi(bridge.invoke), [bridge]);
  const machine = useMemo(() => createSessionMachine(session, profiles), [session, profiles]);
  const [state, send] = useMachine(machine);
  const appearance = useAppearance(bridge.invoke, bridge.onAppearanceChanged);
  const theme = useTheme(appSettings, appearance);
  useEffect(
    () =>
      bridge.onCloseRequested(() => {
        send({ type: 'CLOSE_REQUESTED' });
      }),
    [bridge, send],
  );
  if (!state.matches('workbench') && !state.matches('discarding')) {
    return (
      <ThemeProvider theme={theme.theme}>
        <Flow state={state} send={send} profiles={profiles} manage={manage} />
      </ThemeProvider>
    );
  }
  return (
    <ThemeProvider theme={theme.theme}>
      <Workbench
        state={state}
        send={send}
        session={session}
        methods={methods}
        workspaces={workspaces}
        execution={execution}
        engine={engine}
        presets={presets}
        auth={auth}
        variables={variables}
        appSettings={appSettings}
        environments={environments}
        collections={collections}
        saved={saved}
        examples={examples}
        profiles={profiles}
        manage={manage}
        history={history}
        requestConsole={requestConsole}
        cookies={cookies}
        certificates={certificates}
        proxy={proxy}
        changelog={changelog}
        snippets={snippets}
        home={home}
        search={search}
        onSettingsChanged={theme.refresh}
      />
    </ThemeProvider>
  );
}
