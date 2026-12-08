import type { ReactNode } from 'react';
import type { AuthConfigView } from './api.js';
import { AuthPanel } from './auth-panel.js';
import { useAuth } from './context.js';
import { useAuthTypes, useEffectiveAuth, useStoredAuth } from './use-auth.js';

/** A collection that was never configured sends nothing, so it shows "No Auth"; a folder shows "Inherit". */
const shownFor = (stored: AuthConfigView, isFolder: boolean): AuthConfigView =>
  !isFolder && stored.type === 'inherit' ? { type: 'none', fields: {} } : stored;

/**
 * The Authorization tab of a collection or a folder. Changes are saved at once, as the other tabs of these pages do.
 * A collection has no parent to inherit from, so "inherit" is offered for folders only.
 */
export function NodeAuth({
  ownerId,
  workspaceId,
  isFolder,
}: {
  readonly ownerId: string;
  readonly workspaceId: string;
  readonly isFolder: boolean;
}): ReactNode {
  const env = useAuth();
  const types = useAuthTypes(env?.api);
  const stored = useStoredAuth(env?.api, ownerId, workspaceId);
  const own = stored.config === undefined ? undefined : shownFor(stored.config, isFolder);
  const effective = useEffectiveAuth(env?.api, own, isFolder ? ownerId : undefined);
  if (env === undefined || own === undefined) return null;
  return (
    <AuthPanel
      types={types}
      config={own}
      allowInherit={isFolder}
      effective={effective}
      problem={stored.problem}
      onChange={stored.change}
      onEditInParent={env.openParent}
    />
  );
}
