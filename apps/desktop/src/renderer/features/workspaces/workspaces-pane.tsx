import { useI18n } from '@api-client/ui';
import { useEffect, type ReactNode } from 'react';
import type { WorkspacesApi } from './api.js';
import { DocumentsPanel } from './documents-panel.js';
import { Overview } from './overview.js';
import { SettingsPanel } from './settings-panel.js';
import { useWorkspaceColour } from './use-workspace-colour.js';
import { useWorkspaces } from './use-workspaces.js';
import { WorkspaceDetails } from './workspace-details.js';
import { WorkspaceMenu } from './workspace-menu.js';

/** The workspaces of the profile: the menu and the page of the selected workspace. */
export function WorkspacesPane({
  api,
  onSelectedChange,
  initialId,
}: {
  readonly api: WorkspacesApi;
  /** The workspace the profile had open; it is selected when the window opens. */
  readonly initialId?: string | undefined;
  /** Called with the id of the selected workspace whenever it changes. */
  readonly onSelectedChange?: (workspaceId: string | undefined) => void;
}): ReactNode {
  const { t } = useI18n();
  const [state, actions] = useWorkspaces(api, initialId);
  const { overview } = state;
  const selected = overview?.workspace.id;
  useWorkspaceColour(overview?.workspace.themeColor);
  useEffect(() => {
    onSelectedChange?.(selected);
  }, [onSelectedChange, selected]);
  return (
    <div aria-label={t('workspaces.pane')}>
      <WorkspaceMenu
        lists={state.lists}
        selectedId={overview?.workspace.id ?? ''}
        filter={state.filter}
        message={state.message}
        onFilter={actions.setFilter}
        onSelect={(id) => {
          void actions.select(id);
        }}
        onCreate={actions.create}
      />
      {overview === undefined ? null : (
        <>
          <WorkspaceDetails
            key={overview.workspace.id}
            workspace={overview.workspace}
            message={state.message}
            onChange={actions.change}
            onDuplicate={actions.duplicate}
            onRemove={actions.remove}
          />
          <Overview
            overview={overview}
            others={state.lists.all.filter((workspace) => workspace.id !== overview.workspace.id)}
            onTransfer={actions.transfer}
          />
          <DocumentsPanel
            documents={overview.documents}
            onCreate={actions.createDocument}
            onUpdate={actions.updateDocument}
            onPin={actions.pinDocument}
          />
          <SettingsPanel
            key={`settings-${overview.workspace.id}`}
            workspace={overview.workspace}
            onChange={actions.change}
          />
        </>
      )}
    </div>
  );
}
