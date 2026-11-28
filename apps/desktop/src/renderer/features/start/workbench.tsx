import { GuestBanner } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { FlowProps } from './flow.js';
import type { MethodsApi } from '../request/api.js';
import type { ExecutionApi } from '../request/execution-api.js';
import type { Engine } from '../response/engine.js';
import type { PresetsApi } from '../request/presets-api.js';
import { MainWindow } from '../../shell/main-window.js';
import type { CollectionsApi } from '../collections/api.js';
import { CollectionPage } from '../collections/collection-page.js';
import { CollectionsTree } from '../collections/collections-tree.js';
import { useCollections } from '../collections/use-collections.js';
import type { WorkspacesApi } from '../workspaces/api.js';
import { WorkspacesPane } from '../workspaces/workspaces-pane.js';
import { CloseDialog } from './screens.js';

/** The window of a session: the guest banner only for guests, and the close dialog while a close is requested. */
export function Workbench({
  state,
  send,
  methods,
  workspaces,
  execution,
  engine,
  presets,
  collections,
}: Pick<FlowProps, 'state' | 'send'> & {
  readonly methods: MethodsApi;
  readonly workspaces: WorkspacesApi;
  readonly execution: ExecutionApi;
  readonly engine: Engine;
  readonly presets: PresetsApi;
  readonly collections: CollectionsApi;
}): ReactNode {
  const [workspaceId, setWorkspaceId] = useState<string | undefined>(undefined);
  const [tree, actions] = useCollections(collections, workspaceId);
  const page = tree.overview !== undefined && tree.overview.node.kind !== 'request' ? tree.overview : undefined;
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
      <MainWindow
        methods={methods}
        execution={execution}
        engine={engine}
        presets={presets}
        banner={banner}
        sessionLabel={guest ? 'Guest session' : (state.context.snapshot.profile?.name ?? '')}
        workspaces={<WorkspacesPane api={workspaces} onSelectedChange={setWorkspaceId} />}
        collections={(open) => (
          <CollectionsTree
            state={tree}
            actions={actions}
            onOpenRequest={(node) => {
              open({ elementId: node.id, title: node.name, method: String(node.method) });
            }}
          />
        )}
        collectionPage={
          page === undefined ? null : (
            <CollectionPage
              key={page.node.id}
              overview={page}
              onDescription={(description) => {
                void actions.setDescription(page.node.id, description);
              }}
              onAddRequest={() => {
                void actions.add(page.node.id, 'request');
              }}
            />
          )
        }
        onCreateCollection={() => {
          void actions.createCollection();
        }}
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
