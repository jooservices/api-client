import { GuestBanner } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { FlowProps } from './flow.js';
import type { MethodsApi } from '../request/api.js';
import type { ExecutionApi } from '../request/execution-api.js';
import { MainWindow } from '../../shell/main-window.js';
import type { WorkspacesApi } from '../workspaces/api.js';
import { WorkspacesPane } from '../workspaces/workspaces-pane.js';
import { CloseDialog } from './screens.js';

/** The window of a session: the guest banner only for guests, and the close dialog while a close is requested. */
export function Workbench({
  state,
  send,
  methods,
  workspaces,
  execution,
}: Pick<FlowProps, 'state' | 'send'> & {
  readonly methods: MethodsApi;
  readonly workspaces: WorkspacesApi;
  readonly execution: ExecutionApi;
}): ReactNode {
  const guest = state.context.snapshot.state !== 'signedIn';
  const banner =
    state.context.bannerCollapsed || !guest ? null : (
      <GuestBanner
        onSignIn={() => undefined}
        onCreateProfile={() => undefined}
        onCollapse={() => {
          send({ type: 'COLLAPSE_BANNER' });
        }}
      />
    );
  return (
    <>
      <MainWindow
        methods={methods}
        execution={execution}
        banner={banner}
        sessionLabel={guest ? 'Guest session' : (state.context.snapshot.profile?.name ?? '')}
        workspaces={<WorkspacesPane api={workspaces} />}
      />
      {state.matches({ workbench: 'closing' }) ? (
        <CloseDialog
          onCancel={() => {
            send({ type: 'CANCEL' });
          }}
          onDiscard={() => {
            send({ type: 'DISCARD' });
          }}
        />
      ) : null}
    </>
  );
}
