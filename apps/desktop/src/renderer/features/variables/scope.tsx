import { VariablesProvider, type VariableSource, type VariableView } from '@api-client/ui';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Overview, VariablesApi, Where } from './api.js';

/** A name that is generated when the request is sent. */
const dynamicView = (name: string): VariableView => ({
  name,
  scope: 'dynamic',
  state: 'resolved',
  value: '',
  secret: false,
});

/** What the editors know about variables, built from the overview of the request. */
export function sourceOf(overview: Overview, edit: (name: string, value: string) => Promise<boolean>): VariableSource {
  const byName = new Map(overview.effective.map((info) => [info.name, info]));
  return {
    lookup: (name) => {
      if (name.startsWith('$')) return dynamicView(name);
      const found = byName.get(name);
      return found ?? { name, scope: undefined, state: 'undefined', value: '', secret: false };
    },
    suggestions: () => [
      ...overview.effective.map((info) => ({ name: info.name, scope: info.scope, preview: info.value })),
      ...overview.dynamic.map(({ name, description }) => ({ name, scope: 'dynamic', preview: description })),
    ],
    edit,
  };
}

/** The variables of the request being edited: what is known, how to change a value and how to load it again. */
export interface Scope {
  readonly overview: Overview | undefined;
  readonly setValue: (name: string, value: string) => Promise<boolean>;
}

export interface VariablesScopeProps {
  readonly api: VariablesApi;
  readonly where: Where;
  /** Changes when a variable was created elsewhere, so the overview is loaded again. */
  readonly refreshKey: number;
  readonly children: (scope: Scope) => ReactNode;
}

/** Loads the variables of a request and makes them known to every editor and input below. */
export function VariablesScope({ api, where, refreshKey, children }: VariablesScopeProps): ReactNode {
  const [overview, setOverview] = useState<Overview | undefined>();
  const [reloads, setReloads] = useState(0);
  const { workspaceId, elementId, environmentId } = where;
  useEffect(() => {
    let current = true;
    void api
      .overview({ workspaceId, elementId, environmentId })
      .catch(() => undefined)
      .then((loaded) => {
        if (current) setOverview(loaded);
      });
    return () => {
      current = false;
    };
  }, [api, workspaceId, elementId, environmentId, refreshKey, reloads]);
  const setValue = useCallback(
    async (name: string, value: string): Promise<boolean> => {
      const saved = await api.setValue({ workspaceId, elementId, environmentId }, name, value);
      if (saved) setReloads((count) => count + 1);
      return saved;
    },
    [api, workspaceId, elementId, environmentId],
  );
  const source = useMemo(
    () => (overview === undefined ? undefined : sourceOf(overview, setValue)),
    [overview, setValue],
  );
  const scope = useMemo(() => ({ overview, setValue }), [overview, setValue]);
  return <VariablesProvider source={source}>{children(scope)}</VariablesProvider>;
}
