import type { ReactNode } from 'react';
import { LockScreen } from '../profiles/sign-in-screens.js';
import type { FlowProps } from './flow.js';

export interface LockOverlayProps {
  readonly locked: boolean;
  readonly profile: Parameters<typeof LockScreen>[0]['profile'] | undefined;
  readonly failure: Parameters<typeof LockScreen>[0]['failure'];
  readonly send: FlowProps['send'];
}

/** The lock screen over the window while the profile is locked. */
export function LockOverlay({ locked, profile, failure, send }: LockOverlayProps): ReactNode {
  if (!locked || profile === undefined) return null;
  return (
    <LockScreen
      profile={profile}
      failure={failure}
      onSubmit={(password) => {
        send({ type: 'UNLOCK', password });
      }}
      onSignOut={() => {
        send({ type: 'SIGN_OUT' });
      }}
    />
  );
}
