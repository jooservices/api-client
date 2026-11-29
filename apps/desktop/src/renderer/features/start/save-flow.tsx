import type { ReactNode } from 'react';
import type { ProfilesApi } from '../profiles/api.js';
import { CreateProfileForm } from '../profiles/create-profile-form.js';
import { RecoveryKeyDialog } from '../profiles/recovery-key-dialog.js';
import { SavePasswordScreen } from '../profiles/sign-in-screens.js';
import type { SessionApi } from './api.js';
import type { FlowProps } from './flow.js';
import { SaveProfilePicker, SaveReview } from './save-screens.js';

/** True while the window shows the screens that save a guest session into a profile. */
export const isSaving = (state: FlowProps['state']): boolean =>
  state.matches({ workbench: 'saveCreate' }) || state.matches({ workbench: 'saveSignIn' });

type SaveFlowProps = Pick<FlowProps, 'state' | 'send'> & {
  readonly profiles: ProfilesApi;
  readonly session: SessionApi;
};

function CreateScreens({ state, send, profiles }: SaveFlowProps): ReactNode {
  const { context } = state;
  if (state.matches({ workbench: { saveCreate: 'recoveryKey' } })) {
    return (
      <RecoveryKeyDialog
        recoveryKey={context.recoveryKey}
        copy={(text) => navigator.clipboard.writeText(text)}
        onSaved={() => {
          send({ type: 'KEY_SAVED' });
        }}
      />
    );
  }
  return (
    <>
      {context.saveFailure === '' ? null : <p role="alert">{context.saveFailure}</p>}
      <CreateProfileForm
        check={profiles.check}
        serverErrors={context.errors}
        onSubmit={(input) => {
          send({ type: 'SUBMIT', input });
        }}
        onBack={() => {
          send({ type: 'BACK' });
        }}
      />
    </>
  );
}

function SignInScreens({ state, send, session }: SaveFlowProps): ReactNode {
  const { context } = state;
  const back = (): void => {
    send({ type: 'BACK' });
  };
  if (state.matches({ workbench: { saveSignIn: 'choosing' } })) {
    return (
      <SaveProfilePicker
        profiles={context.profiles}
        onChoose={(profileId) => {
          send({ type: 'SIGN_IN', profileId });
        }}
        onBack={back}
      />
    );
  }
  const reviewing =
    state.matches({ workbench: { saveSignIn: 'review' } }) || state.matches({ workbench: { saveSignIn: 'saving' } });
  if (reviewing) {
    return (
      <SaveReview
        overview={context.overview}
        failure={context.saveFailure}
        loadConflicts={(target) => session.saveConflicts(target)}
        onSave={(choices) => {
          send({ type: 'SAVE', choices });
        }}
        onBack={back}
      />
    );
  }
  return (
    <>
      {context.profiles
        .filter((profile) => profile.id === context.signingIn)
        .map((profile) => (
          <SavePasswordScreen
            key={profile.id}
            profile={profile}
            failure={context.signInFailure}
            onSubmit={(password) => {
              send({ type: 'ATTEMPT', password });
            }}
            onBack={back}
          />
        ))}
    </>
  );
}

/** The screens that save the guest session into a new profile or into an existing one. */
function SaveFlow(props: SaveFlowProps): ReactNode {
  return props.state.matches({ workbench: 'saveCreate' }) ? <CreateScreens {...props} /> : <SignInScreens {...props} />;
}

/** The save screens while a guest session is being saved; nothing otherwise. */
export function SaveOverlay(props: SaveFlowProps): ReactNode {
  return isSaving(props.state) ? <SaveFlow {...props} /> : null;
}
