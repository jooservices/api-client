import {
  WorkspaceError,
  cleanExample,
  copyName,
  emptyResponse,
  formatOf,
  type Example,
  type ExampleDraft,
  type ExampleResponse,
  type TreeNode,
} from '../domain/index.js';
import type {
  ActivityLog,
  Clock,
  ExampleRepository,
  IdGenerator,
  NodeRepository,
  RequestContentRepository,
} from './ports.js';

export interface ExampleDependencies {
  readonly nodes: NodeRepository;
  readonly contents: RequestContentRepository;
  readonly examples: ExampleRepository;
  readonly activity: ActivityLog;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/** The request an example is tried with: its text and the title of the tab that opens it. */
export interface TryExample {
  readonly title: string;
  readonly request: string;
}

/** What documentation and mock servers use: reading the examples of a request, nothing else. */
export interface ExampleReader {
  list(requestId: string): Example[];
  read(id: string): Example;
}

/** The examples of saved requests: create from scratch or from a response, edit, duplicate, delete and try. */
export class ExampleService implements ExampleReader {
  public constructor(private readonly deps: ExampleDependencies) {}

  public list(requestId: string): Example[] {
    this.requireRequest(requestId);
    return this.deps.examples.listFor(requestId);
  }

  public read(id: string): Example {
    return this.require(id);
  }

  /** The starting point of "Add example": the saved request as it is and an empty 200 response. */
  public blank(requestId: string): ExampleDraft {
    const node = this.requireRequest(requestId);
    return {
      name: this.freeName(requestId, 'Example'),
      description: '',
      request: this.deps.contents.find(node.id)?.content ?? '',
      response: emptyResponse(),
    };
  }

  public create(requestId: string, draft: ExampleDraft): Example {
    const node = this.requireRequest(requestId);
    const clean = cleanExample(draft);
    const now = this.now();
    const example: Example = { ...clean, id: this.deps.ids.next(), requestId, createdAt: now, modifiedAt: now };
    this.deps.examples.insert(example);
    this.log(node, `Added example "${example.name}"`);
    return example;
  }

  /** Save as example: the request as it was sent and the response as it came back; the Content-Type gives the format. */
  public createFromResponse(requestId: string, request: string, response: Omit<ExampleResponse, 'format'>): Example {
    const name = this.freeName(requestId, `Example ${String(response.status)}`);
    const type = response.headers.find((header) => header.key.toLowerCase() === 'content-type')?.value;
    return this.create(requestId, {
      name,
      description: '',
      request,
      response: { ...response, format: formatOf(type) },
    });
  }

  public update(id: string, draft: ExampleDraft): Example {
    const current = this.require(id);
    const saved: Example = { ...current, ...cleanExample(draft), modifiedAt: this.now() };
    this.deps.examples.update(saved);
    return saved;
  }

  public rename(id: string, name: string): Example {
    const current = this.require(id);
    return this.update(id, { ...current, name });
  }

  /** A copy named "Name copy" next to the original. */
  public duplicate(id: string): Example {
    const current = this.require(id);
    const names = new Set(this.deps.examples.listFor(current.requestId).map((example) => example.name));
    return this.create(current.requestId, { ...current, name: copyName(current.name, (name) => names.has(name)) });
  }

  public remove(id: string): void {
    const current = this.require(id);
    this.deps.examples.delete(id);
    const node = this.deps.nodes.find(current.requestId);
    if (node !== undefined) this.log(node, `Deleted example "${current.name}"`);
  }

  /** Try: the request of the example, to be opened in a new tab and sent. */
  public tryExample(id: string): TryExample {
    const example = this.require(id);
    return { title: example.name, request: example.request };
  }

  private freeName(requestId: string, base: string): string {
    const names = new Set(this.deps.examples.listFor(requestId).map((example) => example.name));
    return names.has(base) ? copyName(base, (name) => names.has(name)) : base;
  }

  private require(id: string): Example {
    const example = this.deps.examples.find(id);
    if (example === undefined) throw new WorkspaceError('NOT_FOUND', 'The example does not exist.');
    return example;
  }

  private requireRequest(id: string): TreeNode {
    const node = this.deps.nodes.find(id);
    if (node === undefined) throw new WorkspaceError('NOT_FOUND', 'The request does not exist.');
    if (node.kind !== 'request') throw new WorkspaceError('INVALID_PARENT', 'Examples belong to requests.');
    return node;
  }

  private now(): string {
    return this.deps.clock.now().toISOString();
  }

  private log(node: TreeNode, text: string): void {
    this.deps.activity.record(node.workspaceId, text, this.now());
  }
}
