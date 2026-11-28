import { AppShell, GuestBanner, TabBar } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { FlowProps } from './flow.js';
import { CloseDialog } from './screens.js';

/** The window of a session: the guest banner only for guests, and the close dialog while a close is requested. */
export function Workbench({ state, send }: Pick<FlowProps, 'state' | 'send'>): ReactNode {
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
      <AppShell
        header={<>API Client {banner}</>}
        sidebar={null}
        workbench={<TabBar tabs={[{ id: 'new', title: 'New Request' }]} activeId="new" />}
        footer={guest ? 'Guest session' : (state.context.snapshot.profile?.name ?? '')}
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
