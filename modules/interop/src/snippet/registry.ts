import { CliGenerator } from './cli-generator.js';
import { PostmanGenerator } from './postman-generator.js';
import type { SnippetGenerator, SnippetRequest, SnippetResult, SnippetSettings, SnippetTarget } from './types.js';

/** Every generator of the Code panel behind one list: the targets of Postman's generators plus the project's own. */
export class SnippetRegistry {
  public constructor(private readonly generators: readonly SnippetGenerator[]) {}

  /** Every target, in the order of the generators. */
  public targets(): readonly SnippetTarget[] {
    return this.generators.flatMap((generator) => generator.targets());
  }

  /** The snippet for a target; an id no generator has is reported, not thrown. */
  public generate(targetId: string, request: SnippetRequest, settings: SnippetSettings): Promise<SnippetResult> {
    const owner = this.generators.find((generator) => generator.targets().some((target) => target.id === targetId));
    if (owner === undefined) return Promise.resolve({ ok: false, message: `Unknown target ${targetId}.` });
    return owner.generate(targetId, request, settings);
  }
}

/** The registry of the product: the 34 targets of the Postman generators and the API Client CLI. */
export function defaultSnippetRegistry(): SnippetRegistry {
  return new SnippetRegistry([new PostmanGenerator(), new CliGenerator()]);
}
