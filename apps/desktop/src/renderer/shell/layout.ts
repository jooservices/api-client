import { withoutAuth, type HttpRequest } from '@api-client/requests';
import { z } from 'zod';
import { emptyTabs, openNew, restoreTabs, type TabState } from './tab-store.js';

const layoutSchema = z.object({
  version: z.literal(1),
  workspaceId: z.string().optional(),
  activeIndex: z.number(),
  tabs: z.array(
    z.object({
      title: z.string(),
      method: z.string(),
      elementId: z.string().optional(),
      dirty: z.boolean(),
      request: z.unknown().optional(),
    }),
  ),
});

/** The workspace and the tabs a profile had open, kept as one document by the main process. */
export type Layout = z.infer<typeof layoutSchema>;

/** The tabs of the window; `keepDrafts` keeps the unsaved edits, otherwise a tab with unsaved edits is not kept. */
export function layoutOf(
  state: TabState,
  drafts: Readonly<Record<string, HttpRequest>>,
  workspaceId: string | undefined,
  keepDrafts: boolean,
): Layout {
  const kept = state.tabs.filter((tab) => keepDrafts || !tab.dirty || tab.elementId !== undefined);
  const activeId = kept.some((tab) => tab.id === state.activeId) ? state.activeId : undefined;
  return {
    version: 1,
    ...(workspaceId === undefined ? {} : { workspaceId }),
    activeIndex: Math.max(
      0,
      kept.findIndex((tab) => tab.id === activeId),
    ),
    tabs: kept.map((tab) => {
      const keep = keepDrafts && tab.dirty;
      const draft = drafts[tab.id];
      return {
        title: tab.title,
        method: tab.method,
        ...(tab.elementId === undefined ? {} : { elementId: tab.elementId }),
        dirty: keep,
        // The layout is stored with the profile session: a secret of the authorization draft is not written there.
        ...(keep && draft !== undefined ? { request: withoutAuth(draft) } : {}),
      };
    }),
  };
}

/** The document the main process keeps: the tabs of the window plus the workspace that was selected. */
export function serializeLayout(tabs: Layout, workspaceId: string | undefined): string {
  return JSON.stringify(workspaceId === undefined ? tabs : { ...tabs, workspaceId });
}

/** The layout in a snapshot, or nothing when there is none or it is not a layout this version understands. */
export function parseLayout(text: string | undefined): Layout | undefined {
  if (text === undefined) return undefined;
  try {
    const parsed = layoutSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export interface RestoredWindow {
  readonly tabs: TabState;
  readonly drafts: Readonly<Record<string, HttpRequest>>;
}

/** The tabs and the unsaved edits of a layout, with the ids the tab store gives them. */
export function restoreWindow(layout: Layout): RestoredWindow {
  const tabs = restoreTabs(layout.tabs, layout.activeIndex);
  const drafts = Object.fromEntries(
    tabs.tabs.flatMap((tab, index) => {
      const request = layout.tabs[index]?.request;
      return request === undefined ? [] : [[tab.id, request as HttpRequest]];
    }),
  );
  return { tabs, drafts };
}

/** The window a profile starts with: its remembered tabs, or one new empty tab. */
export function startWindow(layout: Layout | undefined): RestoredWindow {
  return layout === undefined ? { tabs: openNew(emptyTabs), drafts: {} } : restoreWindow(layout);
}
