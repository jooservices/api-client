import { useEffect, useState } from 'react';
import type { AuthApi, AuthConfigView, AuthTypeView, EffectiveAuthView } from './api.js';

/** The Auth Type dropdown, read once. */
export function useAuthTypes(api: AuthApi | undefined): readonly AuthTypeView[] {
  const [types, setTypes] = useState<readonly AuthTypeView[]>([]);
  useEffect(() => {
    if (api === undefined) return;
    void api.types().then(setTypes);
  }, [api]);
  return types;
}

/** What the configuration would use, read again when the configuration or the element changes. */
export function useEffectiveAuth(
  api: AuthApi | undefined,
  own: AuthConfigView | undefined,
  elementId: string | undefined,
): EffectiveAuthView | undefined {
  const [effective, setEffective] = useState<EffectiveAuthView | undefined>(undefined);
  // The content of `own` is the dependency, so that a new object with the same content does not ask again.
  const key = own === undefined ? undefined : JSON.stringify(own);
  useEffect(() => {
    if (api === undefined || key === undefined) return undefined;
    let current = true;
    void api.effective(JSON.parse(key) as AuthConfigView, elementId).then((view) => {
      if (current) setEffective(view);
    });
    return () => {
      current = false;
    };
  }, [api, key, elementId]);
  return effective;
}

/** The stored configuration of an element, with a setter that saves it; the problem is the refusal of a save. */
export function useStoredAuth(
  api: AuthApi | undefined,
  ownerId: string | undefined,
  workspaceId: string | undefined,
): {
  readonly config: AuthConfigView | undefined;
  readonly problem: string | undefined;
  readonly change: (config: AuthConfigView) => void;
} {
  const [config, setConfig] = useState<AuthConfigView | undefined>(undefined);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  useEffect(() => {
    setConfig(undefined);
    setProblem(undefined);
    if (api === undefined || ownerId === undefined) return;
    void api.get(ownerId).then(setConfig);
  }, [api, ownerId]);
  const change = (next: AuthConfigView): void => {
    setConfig(next);
    if (api === undefined || ownerId === undefined || workspaceId === undefined) return;
    void api.set(ownerId, workspaceId, next).then((outcome) => {
      setProblem(outcome.ok ? undefined : outcome.message);
    });
  };
  return { config, problem, change };
}
