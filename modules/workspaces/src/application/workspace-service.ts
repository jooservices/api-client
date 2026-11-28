import {
  WorkspaceError,
  cleanName,
  cleanTags,
  copyName,
  templateById,
  type Activity,
  type ElementKind,
  type TemplateId,
  type Workspace,
  type WorkspaceDocument,
  type WorkspaceElement,
} from '../domain/index.js';
import type {
  ActivityLog,
  Clock,
  DocumentRepository,
  ElementRepository,
  IdGenerator,
  WorkspaceRepository,
} from './ports.js';

export interface WorkspaceDependencies {
  readonly workspaces: WorkspaceRepository;
  readonly documents: DocumentRepository;
  readonly elements: ElementRepository;
  readonly activity: ActivityLog;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface NewWorkspace {
  readonly name: string;
  readonly description: string;
  readonly template: TemplateId;
}

export interface WorkspaceLists {
  readonly recent: Workspace[];
  readonly all: Workspace[];
}

export interface Overview {
  readonly workspace: Workspace;
  /** The pinned document, shown first on the overview. */
  readonly readme: WorkspaceDocument | undefined;
  readonly documents: WorkspaceDocument[];
  readonly elements: WorkspaceElement[];
  readonly counts: Partial<Record<ElementKind, number>>;
  readonly activity: Activity[];
}

export interface WorkspaceSettings {
  readonly defaultEnvironment: string | undefined;
  readonly themeColor: string | undefined;
}

const RECENT_COUNT = 5;
const ACTIVITY_COUNT = 10;
const DEFAULT_NAME = 'My Workspace';

const byName = (a: Workspace, b: Workspace): number => a.name.localeCompare(b.name);

/** The use cases of local workspaces; every workspace belongs to one profile. */
export class WorkspaceService {
  public constructor(private readonly deps: WorkspaceDependencies) {}

  /** Every profile has at least one workspace: a blank one is created when there is none. */
  public ensureDefault(profileId: string): void {
    if (this.deps.workspaces.list(profileId).length === 0) {
      this.create(profileId, { name: DEFAULT_NAME, description: '', template: 'blank' });
    }
  }

  /** The recent workspaces and all of them (favourites first), both narrowed by the filter text. */
  public list(profileId: string, filter = ''): WorkspaceLists {
    this.ensureDefault(profileId);
    const needle = filter.trim().toLowerCase();
    const matching = this.deps.workspaces
      .list(profileId)
      .filter(
        (w) => needle === '' || w.name.toLowerCase().includes(needle) || w.tags.some((tag) => tag.includes(needle)),
      );
    const recent = [...matching]
      .sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt) || byName(a, b))
      .slice(0, RECENT_COUNT);
    const all = [...matching].sort((a, b) => Number(b.favourite) - Number(a.favourite) || byName(a, b));
    return { recent, all };
  }

  public create(profileId: string, input: NewWorkspace): Workspace {
    const name = this.freeName(profileId, input.name);
    const now = this.deps.clock.now().toISOString();
    const workspace: Workspace = {
      id: this.deps.ids.next(),
      profileId,
      name,
      description: input.description.trim(),
      template: input.template,
      favourite: false,
      tags: [],
      defaultEnvironment: undefined,
      themeColor: undefined,
      createdAt: now,
      lastOpenedAt: now,
    };
    this.deps.workspaces.insert(workspace);
    this.applyTemplate(workspace);
    this.log(workspace.id, `Created from the ${templateById(input.template).label} template`);
    return workspace;
  }

  public rename(id: string, name: string): Workspace {
    const workspace = this.require(id);
    const cleaned = this.freeName(workspace.profileId, name, id);
    return this.save({ ...workspace, name: cleaned }, `Renamed to ${cleaned}`);
  }

  public setDescription(id: string, description: string): Workspace {
    return this.save({ ...this.require(id), description: description.trim() }, 'Description changed');
  }

  public setFavourite(id: string, favourite: boolean): Workspace {
    return this.save({ ...this.require(id), favourite }, favourite ? 'Marked as favourite' : 'Removed from favourites');
  }

  public setTags(id: string, tags: readonly string[]): Workspace {
    return this.save({ ...this.require(id), tags: cleanTags(tags) }, 'Tags changed');
  }

  public setSettings(id: string, settings: WorkspaceSettings): Workspace {
    return this.save({ ...this.require(id), ...settings }, 'Settings changed');
  }

  /** Opening a workspace makes it the most recent one. */
  public open(id: string): Workspace {
    const workspace = this.require(id);
    const opened = { ...workspace, lastOpenedAt: this.deps.clock.now().toISOString() };
    this.deps.workspaces.update(opened);
    return opened;
  }

  /** A copy with the documents and elements; the name is the first free "<name> copy". */
  public duplicate(id: string): Workspace {
    const source = this.require(id);
    const name = copyName(source.name, (candidate) => this.deps.workspaces.nameTaken(source.profileId, candidate));
    const now = this.deps.clock.now().toISOString();
    const copy: Workspace = {
      ...source,
      id: this.deps.ids.next(),
      name,
      favourite: false,
      createdAt: now,
      lastOpenedAt: now,
    };
    this.deps.workspaces.insert(copy);
    for (const document of this.deps.documents.list(id)) {
      this.deps.documents.insert({ ...document, id: this.deps.ids.next(), workspaceId: copy.id });
    }
    for (const element of this.deps.elements.list(id)) {
      this.deps.elements.insert({ ...element, id: this.deps.ids.next(), workspaceId: copy.id });
    }
    this.log(copy.id, `Duplicated from ${source.name}`);
    return copy;
  }

  /** Deleting needs the name typed again and is refused for the only workspace of a profile. */
  public remove(id: string, confirmation: string): void {
    const workspace = this.require(id);
    if (this.deps.workspaces.list(workspace.profileId).length <= 1) {
      throw new WorkspaceError('LAST_WORKSPACE', 'A profile keeps at least one workspace.');
    }
    if (confirmation !== workspace.name) {
      throw new WorkspaceError('CONFIRMATION_MISMATCH', 'Type the name of the workspace to delete it.');
    }
    this.deps.workspaces.delete(id);
  }

  public overview(id: string): Overview {
    const workspace = this.require(id);
    const documents = this.deps.documents.list(id);
    return {
      workspace,
      readme: documents.find((document) => document.pinned),
      documents,
      elements: this.deps.elements.list(id),
      counts: this.deps.elements.counts(id),
      activity: this.deps.activity.recent(id, ACTIVITY_COUNT),
    };
  }

  public createDocument(workspaceId: string, title: string, body: string): WorkspaceDocument {
    this.require(workspaceId);
    const document = this.newDocument(workspaceId, title.trim() === '' ? 'Untitled' : title.trim(), body, false);
    this.deps.documents.insert(document);
    this.log(workspaceId, `Document ${document.title} created`);
    return document;
  }

  public updateDocument(id: string, title: string, body: string): WorkspaceDocument {
    const document = this.requireDocument(id);
    const updated = { ...document, title: title.trim() === '' ? document.title : title.trim(), body };
    this.deps.documents.update(updated);
    return updated;
  }

  /** Pinning a document unpins the one that was pinned before. */
  public pinDocument(id: string): WorkspaceDocument {
    const document = this.requireDocument(id);
    this.deps.documents.unpinAll(document.workspaceId);
    const pinned = { ...document, pinned: true };
    this.deps.documents.update(pinned);
    this.log(document.workspaceId, `Document ${document.title} pinned`);
    return pinned;
  }

  public moveElements(ids: readonly string[], toWorkspaceId: string): number {
    const found = this.elementsFor(ids, toWorkspaceId);
    this.deps.elements.move(
      found.map((element) => element.id),
      toWorkspaceId,
    );
    this.log(toWorkspaceId, `${String(found.length)} element(s) moved in`);
    return found.length;
  }

  public copyElements(ids: readonly string[], toWorkspaceId: string): number {
    const found = this.elementsFor(ids, toWorkspaceId);
    for (const element of found) {
      this.deps.elements.insert({ ...element, id: this.deps.ids.next(), workspaceId: toWorkspaceId });
    }
    this.log(toWorkspaceId, `${String(found.length)} element(s) copied in`);
    return found.length;
  }

  private elementsFor(ids: readonly string[], toWorkspaceId: string): WorkspaceElement[] {
    this.require(toWorkspaceId);
    const found = this.deps.elements.findMany(ids);
    if (found.some((element) => element.workspaceId === toWorkspaceId)) {
      throw new WorkspaceError('SAME_WORKSPACE', 'The elements are already in that workspace.');
    }
    return found;
  }

  private applyTemplate(workspace: Workspace): void {
    const template = templateById(workspace.template);
    const readme = this.newDocument(workspace.id, 'README', template.readme, true);
    this.deps.documents.insert(readme);
    for (const element of template.elements) {
      this.deps.elements.insert({
        id: this.deps.ids.next(),
        workspaceId: workspace.id,
        kind: element.kind,
        name: element.name,
        createdAt: workspace.createdAt,
      });
    }
  }

  private newDocument(workspaceId: string, title: string, body: string, pinned: boolean): WorkspaceDocument {
    return {
      id: this.deps.ids.next(),
      workspaceId,
      title,
      body,
      pinned,
      createdAt: this.deps.clock.now().toISOString(),
    };
  }

  private freeName(profileId: string, name: string, exceptId?: string): string {
    const cleaned = cleanName(name);
    if (this.deps.workspaces.nameTaken(profileId, cleaned, exceptId)) {
      throw new WorkspaceError('NAME_TAKEN', 'Another workspace already has that name.');
    }
    return cleaned;
  }

  private save(workspace: Workspace, activity: string): Workspace {
    this.deps.workspaces.update(workspace);
    this.log(workspace.id, activity);
    return workspace;
  }

  private log(workspaceId: string, text: string): void {
    this.deps.activity.record(workspaceId, text, this.deps.clock.now().toISOString());
  }

  private require(id: string): Workspace {
    const found = this.deps.workspaces.find(id);
    if (found === undefined) throw new WorkspaceError('NOT_FOUND', 'The workspace does not exist.');
    return found;
  }

  private requireDocument(id: string): WorkspaceDocument {
    const found = this.deps.documents.find(id);
    if (found === undefined) throw new WorkspaceError('NOT_FOUND', 'The document does not exist.');
    return found;
  }
}
