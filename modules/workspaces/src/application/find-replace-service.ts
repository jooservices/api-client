import { parseSavedRequest, serializeRequest, type HttpRequest } from '@api-client/requests';
import {
  REPLACE_FIELDS,
  compilePattern,
  countMatches,
  isWithin,
  replaceText,
  rootsOf,
  sampleOf,
  type FindSpec,
  type ReplaceField,
  type TreeNode,
} from '../domain/index.js';
import type { ChangelogService } from './changelog-service.js';
import type { Clock, NodeRepository, RequestContentRepository } from './ports.js';
import { fieldTexts, mapField, type RequestField } from './request-fields.js';

export interface FindReplaceDependencies {
  readonly nodes: NodeRepository;
  readonly contents: RequestContentRepository;
  readonly changelog: ChangelogService;
  readonly clock: Clock;
}

/** The matches of one field of one element. */
export interface FieldMatch {
  readonly elementId: string;
  readonly name: string;
  readonly kind: TreeNode['kind'];
  readonly field: ReplaceField;
  readonly count: number;
  readonly before: string;
  readonly after: string;
  /** True when the element has unsaved edits: it is listed and left alone until it is saved. */
  readonly skipped: boolean;
}

export interface SkippedElement {
  readonly id: string;
  readonly name: string;
}

export interface FindPreview {
  readonly matches: readonly FieldMatch[];
  /** Matches that a replace would change (those of skipped elements are not counted). */
  readonly total: number;
  readonly elements: number;
  readonly skipped: readonly SkippedElement[];
}

export interface Selection {
  readonly elementId: string;
  readonly field: ReplaceField;
}

export interface ReplaceResult {
  readonly replaced: number;
  readonly elements: number;
  readonly skipped: readonly SkippedElement[];
  /** The changelog entries the replace wrote (one per collection it touched): what undo needs. */
  readonly entryIds: readonly string[];
}

const REQUEST_FIELDS: readonly RequestField[] = ['url', 'headers', 'body'];

const isRequestField = (field: ReplaceField): field is RequestField => REQUEST_FIELDS.includes(field as RequestField);

interface Candidate {
  readonly node: TreeNode;
  readonly request: HttpRequest | undefined;
}

/** Find and replace over the elements of a workspace: a preview, one replace that is one change, and its undo. */
export class FindReplaceService {
  public constructor(private readonly deps: FindReplaceDependencies) {}

  public preview(workspaceId: string, spec: FindSpec, unsaved: ReadonlySet<string>): FindPreview {
    const pattern = compilePattern(spec);
    const matches = this.candidates(workspaceId, spec).flatMap((candidate) =>
      (spec.fields.length === 0 ? REPLACE_FIELDS : spec.fields).flatMap((field) => {
        const texts = this.textsOf(candidate, field);
        const samples = texts.flatMap((text) => sampleOf(text, pattern, spec) ?? []);
        const [first] = samples;
        if (first === undefined) return [];
        return [
          {
            elementId: candidate.node.id,
            name: candidate.node.name,
            kind: candidate.node.kind,
            field,
            count: texts.reduce((sum, text) => sum + countMatches(text, pattern), 0),
            before: first.before,
            after: first.after,
            skipped: unsaved.has(candidate.node.id),
          },
        ];
      }),
    );
    const active = matches.filter((match) => !match.skipped);
    const skipped = [...new Map(matches.filter((match) => match.skipped).map((m) => [m.elementId, m])).values()];
    return {
      matches,
      total: active.reduce((sum, match) => sum + match.count, 0),
      elements: new Set(active.map((match) => match.elementId)).size,
      skipped: skipped.map((match) => ({ id: match.elementId, name: match.name })),
    };
  }

  /**
   * Replaces the selected matches (every match when no selection is given) as one command: one changelog entry per
   * collection it touches, so one undo returns everything. Elements with unsaved edits are skipped.
   */
  public replace(
    workspaceId: string,
    spec: FindSpec,
    selection: readonly Selection[] | undefined,
    unsaved: ReadonlySet<string>,
    author: string,
  ): ReplaceResult {
    const preview = this.preview(workspaceId, spec, unsaved);
    const chosen = preview.matches.filter(
      (match) =>
        !match.skipped &&
        (selection === undefined ||
          selection.some((item) => item.elementId === match.elementId && item.field === match.field)),
    );
    const ids = [...new Set(chosen.map((match) => match.elementId))];
    const pattern = compilePattern(spec);
    const targets = this.candidates(workspaceId, spec).filter((candidate) => ids.includes(candidate.node.id));
    const roots = rootsOf(this.deps.nodes.list(workspaceId));
    const collections = [...new Set(ids.map((id) => String(roots.get(id))))];
    const latest = (): string[] => collections.map((id) => this.deps.changelog.list(id, 1)[0]?.id ?? '');
    const before = latest();
    this.deps.changelog.track({ workspaceId, nodeIds: ids, summary: summary(spec, ids.length) }, author, () => {
      for (const candidate of targets) {
        const fields = chosen.filter((match) => match.elementId === candidate.node.id).map((match) => match.field);
        this.apply(candidate, fields, (text) => replaceText(text, pattern, spec), author);
      }
    });
    const after = latest();
    return {
      replaced: chosen.reduce((sum, match) => sum + match.count, 0),
      elements: ids.length,
      skipped: preview.skipped,
      entryIds: after.filter((id, index) => id !== '' && id !== before[index]),
    };
  }

  /** Returns every collection the replace touched to how it was before it. */
  public undo(entryIds: readonly string[], author: string): void {
    for (const id of entryIds) this.deps.changelog.undo(id, author);
  }

  private candidates(workspaceId: string, spec: FindSpec): Candidate[] {
    const nodes = this.deps.nodes.list(workspaceId);
    return nodes
      .filter((node) => spec.kinds.length === 0 || spec.kinds.includes(node.kind))
      .filter((node) => spec.scopeId === undefined || isWithin(nodes, spec.scopeId, node.id))
      .map((node) => ({ node, request: this.requestOf(node) }));
  }

  private requestOf(node: TreeNode): HttpRequest | undefined {
    if (node.kind !== 'request') return undefined;
    const stored = this.deps.contents.find(node.id);
    return stored === undefined ? undefined : parseSavedRequest(stored.content);
  }

  private textsOf(candidate: Candidate, field: ReplaceField): string[] {
    if (field === 'name') return [candidate.node.name];
    if (field === 'description') return [candidate.node.description];
    const { request } = candidate;
    return request === undefined ? [] : fieldTexts(request, field);
  }

  private apply(
    candidate: Candidate,
    fields: readonly ReplaceField[],
    change: (text: string) => string,
    author: string,
  ): void {
    const { node } = candidate;
    const next: TreeNode = {
      ...node,
      name: fields.includes('name') ? change(node.name) : node.name,
      description: fields.includes('description') ? change(node.description) : node.description,
      modifiedAt: this.deps.clock.now().toISOString(),
    };
    this.deps.nodes.update(next);
    const { request } = candidate;
    const requestFields = fields.filter(isRequestField);
    if (request === undefined || requestFields.length === 0) return;
    const replaced = requestFields.reduce((current, field) => mapField(current, field, change), request);
    // The creator of content that exists is kept by the repository; the author only matters for a first save.
    this.deps.contents.save(node.id, serializeRequest(replaced), author);
  }
}

const summary = (spec: FindSpec, elements: number): string =>
  `Replaced "${spec.find}" with "${spec.replace}" in ${String(elements)} element${elements === 1 ? '' : 's'}`;
