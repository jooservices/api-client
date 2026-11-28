import { createClient, type Invoke } from '@api-client/ipc';
import type { z } from 'zod';
import {
  documentSchema,
  workspaceSchema,
  workspacesChangeChannel,
  workspacesCreateChannel,
  workspacesDeleteChannel,
  workspacesDocumentChannel,
  workspacesDuplicateChannel,
  workspacesElementsChannel,
  workspacesListChannel,
  workspacesOverviewChannel,
} from '../../../shared/workspace-channels.js';

export type WorkspaceView = z.infer<typeof workspaceSchema>;
export type DocumentView = z.infer<typeof documentSchema>;
export type Template = WorkspaceView['template'];

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

export type OverviewView = Extract<z.infer<typeof workspacesOverviewChannel.response>, { ok: true }>['value'];
export type Change = z.infer<typeof workspacesChangeChannel.request>['change'];
type DocumentAction = z.infer<typeof workspacesDocumentChannel.request>;

export interface WorkspaceLists {
  readonly recent: readonly WorkspaceView[];
  readonly all: readonly WorkspaceView[];
}

export interface WorkspacesApi {
  readonly list: (filter: string) => Promise<WorkspaceLists>;
  readonly create: (input: {
    name: string;
    description: string;
    template: Template;
  }) => Promise<Outcome<WorkspaceView>>;
  readonly change: (id: string, change: Change) => Promise<Outcome<WorkspaceView>>;
  readonly duplicate: (id: string) => Promise<Outcome<WorkspaceView>>;
  readonly remove: (id: string, confirmation: string) => Promise<Outcome<object>>;
  readonly overview: (id: string) => Promise<Outcome<OverviewView>>;
  readonly document: (action: DocumentAction) => Promise<Outcome<DocumentView>>;
  readonly elements: (
    action: 'move' | 'copy',
    ids: readonly string[],
    toWorkspaceId: string,
  ) => Promise<Outcome<{ count: number }>>;
}

type Answer<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

const outcome = <T>(answer: Answer<T>): Outcome<T> => (answer.ok ? answer : { ok: false, message: answer.message });

/** The workspace calls of the main process as plain functions that answer with an outcome. */
export function createWorkspacesApi(invoke: Invoke): WorkspacesApi {
  const call = createClient(invoke);
  return {
    list: (filter) => call(workspacesListChannel, { filter }),
    create: async (input) => outcome(await call(workspacesCreateChannel, input)),
    change: async (id, change) => outcome(await call(workspacesChangeChannel, { id, change })),
    duplicate: async (id) => outcome(await call(workspacesDuplicateChannel, { id })),
    remove: async (id, confirmation) => outcome(await call(workspacesDeleteChannel, { id, confirmation })),
    overview: async (id) => outcome(await call(workspacesOverviewChannel, { id })),
    document: async (action) => outcome(await call(workspacesDocumentChannel, action)),
    elements: async (action, ids, toWorkspaceId) =>
      outcome(await call(workspacesElementsChannel, { action, ids: [...ids], toWorkspaceId })),
  };
}
