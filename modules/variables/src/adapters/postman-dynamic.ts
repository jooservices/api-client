import collections from 'postman-collection';
import {
  DYNAMIC_VARIABLE_CATALOG,
  DynamicVariableRegistry,
  type DynamicVariableDefinition,
  type DynamicVariableProvider,
} from '../domain/index.js';

export type ImageVariableMode = 'url' | 'data-uri';

/**
 * Decision OD-07 (BR FR-VAR-06-19): image dynamic variables default to `'url'` to match Postman output
 * (`postman-collection`), and can be switched to `'data-uri'` for offline SVG data URIs.
 */
export const DEFAULT_IMAGE_MODE: ImageVariableMode = 'url';

export interface DynamicVariableProviderOptions {
  readonly imageMode?: ImageVariableMode;
}

function localImageDataUri(name: string, sequence: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="100%" height="100%" fill="#808080"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff">${name}-${String(sequence)}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/** Dynamic variable provider backed by `postman-collection` behind the domain registry (one entry per variable). */
export class PostmanDynamicVariableProvider implements DynamicVariableProvider {
  private readonly registry = new DynamicVariableRegistry();

  public constructor(options: DynamicVariableProviderOptions = {}) {
    const imageMode = options.imageMode ?? DEFAULT_IMAGE_MODE;
    const scope = new collections.VariableScope();
    let sequence = 0;
    for (const definition of DYNAMIC_VARIABLE_CATALOG) {
      const generate =
        imageMode === 'data-uri' && definition.group === 'images'
          ? (): string => localImageDataUri(definition.name, ++sequence)
          : (): string => scope.replaceIn(`{{${definition.name}}}`);
      this.registry.register({ ...definition, generate });
    }
  }

  public has(name: string): boolean {
    return this.registry.has(name);
  }

  public resolve(name: string): string | undefined {
    return this.registry.resolve(name);
  }

  public list(): readonly DynamicVariableDefinition[] {
    return this.registry.list();
  }
}
