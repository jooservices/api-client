import { createContext, useContext, type ReactNode } from 'react';
import type { AuthApi } from './api.js';

/** What the Authorization tabs need from the window: the API and how to open the parent that provides auth. */
export interface AuthEnvironment {
  readonly api: AuthApi;
  /** Opens a folder or collection on its Authorization tab ("Edit in parent"). */
  readonly openParent: (id: string) => void;
  /** The folder or collection that was opened this way: its Authorization tab is shown first. */
  readonly focused?: string | undefined;
}

const AuthContext = createContext<AuthEnvironment | undefined>(undefined);

/** Offers the authorization to the tabs below; without it no Authorization tab is shown. */
export function AuthProvider({
  value,
  children,
}: {
  readonly value: AuthEnvironment | undefined;
  readonly children: ReactNode;
}): ReactNode {
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** The authorization of the window, or nothing when the window has none. */
export function useAuth(): AuthEnvironment | undefined {
  return useContext(AuthContext);
}
