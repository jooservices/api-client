import {
  HOME_ELEMENT_LIMIT,
  HOME_RUN_LIMIT,
  type AttentionItem,
  type RecentElement,
  type RunSummary,
  type Workspace,
} from '../domain/index.js';
import type { HomeProvider, RecentElements } from './ports.js';

export interface HomeView {
  readonly elements: RecentElement[];
  readonly workspaces: Workspace[];
  /** Newest first; empty until the runner supplies runs. */
  readonly runs: RunSummary[];
  /** Empty until failed scheduled runs, stopped mocks or folder-sync conflicts exist. */
  readonly attention: AttentionItem[];
}

export interface HomeDependencies {
  readonly elements: RecentElements;
  /** The recent workspaces of a profile (the workspace service answers this). */
  readonly workspaces: { list(profileId: string): { readonly recent: Workspace[] } };
  readonly providers: readonly HomeProvider[];
}

/** Builds the Home page: recent elements, recent workspaces, and what the other features add. */
export class HomeService {
  public constructor(private readonly deps: HomeDependencies) {}

  public view(profileId: string): HomeView {
    const { providers } = this.deps;
    return {
      elements: this.deps.elements.recent(profileId, HOME_ELEMENT_LIMIT),
      workspaces: this.deps.workspaces.list(profileId).recent,
      runs: providers
        .flatMap((provider) => provider.runs(profileId, HOME_RUN_LIMIT))
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, HOME_RUN_LIMIT),
      attention: providers.flatMap((provider) => provider.attention(profileId)),
    };
  }
}
