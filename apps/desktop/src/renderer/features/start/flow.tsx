import type { ReactNode } from 'react';
import type { SnapshotFrom } from 'xstate';
import type { ProfilesApi } from '../profiles/api.js';
import { CreateProfileForm } from '../profiles/create-profile-form.js';
import { RecoveryKeyDialog } from '../profiles/recovery-key-dialog.js';
import type { SessionMachine, SessionMachineEvent } from './machine.js';
import { RecoveryPrompt, StartScreen } from './screens.js';

export interface FlowProps {
  readonly state: SnapshotFrom<SessionMachine>;
  readonly send: (event: SessionMachineEvent) => void;
  readonly profiles: ProfilesApi;
}

/** The screens that come before the workbench: start, profile creation and the recovery of a guest session. */
export function Flow({ state, send, profiles }: FlowProps): ReactNode {
  if (state.matches('start')) {
    return (
      <StartScreen
        profiles={state.context.profiles}
        onContinue={() => {
          send({ type: 'CONTINUE_AS_GUEST' });
        }}
        onCreateProfile={() => {
          send({ type: 'CREATE_PROFILE' });
        }}
      />
    );
  }
  if (state.matches({ createProfile: 'recoveryKey' })) {
    return (
      <RecoveryKeyDialog
        recoveryKey={state.context.recoveryKey}
        copy={(text) => navigator.clipboard.writeText(text)}
        onSaved={() => {
          send({ type: 'KEY_SAVED' });
        }}
      />
    );
  }
  if (state.matches('createProfile')) {
    return (
      <CreateProfileForm
        check={profiles.check}
        serverErrors={state.context.errors}
        onSubmit={(input) => {
          send({ type: 'SUBMIT', input });
        }}
        onBack={() => {
          send({ type: 'BACK' });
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
  return null;
}
