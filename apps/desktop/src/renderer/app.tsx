import type { Invoke } from '@api-client/ipc';
import { AppShell, GuestBanner, TabBar } from '@api-client/ui';
import { useMachine } from '@xstate/react';
import { useEffect, useMemo, type ReactNode } from 'react';
import { createSessionApi } from './features/start/api.js';
import { createSessionMachine } from './features/start/machine.js';
import { CloseDialog, RecoveryPrompt, StartScreen } from './features/start/screens.js';

export interface Bridge {
  readonly invoke: Invoke;
  readonly onCloseRequested: (listener: () => void) => () => void;
}

/** The window: start screen, recovery prompt or the workbench of the session. */
export function App({ bridge }: { readonly bridge: Bridge }): ReactNode {
  const machine = useMemo(() => createSessionMachine(createSessionApi(bridge.invoke)), [bridge]);
  const [state, send] = useMachine(machine);
  useEffect(
    () =>
      bridge.onCloseRequested(() => {
        send({ type: 'CLOSE_REQUESTED' });
      }),
    [bridge, send],
  );
  if (state.matches('start')) {
    return (
      <StartScreen
        onContinue={() => {
          send({ type: 'CONTINUE_AS_GUEST' });
        }}
      />
    );
  }
  if (state.matches('recovery')) {
    return (
      <RecoveryPrompt
        onRecover={() => {
          send({ type: 'RECOVER' });
        }}
        onDecline={() => {
          send({ type: 'DECLINE' });
        }}
      />
    );
  }
  if (!state.matches('workbench') && !state.matches('discarding')) return null;
  const banner = state.context.bannerCollapsed ? null : (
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
      <AppShell
        header={<>API Client {banner}</>}
        sidebar={null}
        workbench={<TabBar tabs={[{ id: 'new', title: 'New Request' }]} activeId="new" />}
        footer="Guest session"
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
