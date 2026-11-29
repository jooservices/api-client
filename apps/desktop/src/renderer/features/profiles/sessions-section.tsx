import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { SessionSnapshot } from '../start/api.js';
import type { ActiveSession, ManageApi } from './manage-api.js';

export interface SessionsSectionProps {
  readonly api: ManageApi;
  /** This window's own session was ended: the profile is signed out. */
  readonly onSignedOut: (snapshot: SessionSnapshot) => void;
}

const KIND: Readonly<Record<ActiveSession['kind'], string>> = { window: 'Application window', cli: 'Command line' };

/** The active sessions of the profile, application windows and command-line logins, each with an End button. */
export function SessionsSection({ api, onSignedOut }: SessionsSectionProps): ReactNode {
  const [sessions, setSessions] = useState<readonly ActiveSession[]>([]);
  const refresh = useCallback((): void => {
    void api.sessions().then(setSessions);
  }, [api]);
  useEffect(refresh, [refresh]);
  return (
    <section aria-label="Active sessions" style={{ display: 'grid', gap: 'var(--space-2)' }}>
      <h3>Active sessions</h3>
      <ul style={{ margin: 0, paddingLeft: 'var(--space-4)' }}>
        {sessions.map((session) => (
          <li key={session.id}>
            {KIND[session.kind]}: {session.label}
            {session.current ? ' (this window)' : ''}, since {session.startedAt}{' '}
            <button
              type="button"
              aria-label={`End session ${session.label}`}
              onClick={() => {
                void api.endSession(session.id).then((outcome) => {
                  if (outcome.ok && outcome.snapshot.state === 'start') onSignedOut(outcome.snapshot);
                  else refresh();
                });
              }}
            >
              End
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
