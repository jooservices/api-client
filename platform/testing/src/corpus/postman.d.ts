declare module 'postman-runtime' {
  export interface Assertion {
    readonly name: string;
    readonly passed: boolean;
    readonly error: { readonly message: string } | null;
  }
  export interface Callbacks {
    assertion?(cursor: unknown, assertions: readonly Assertion[]): void;
    beforeRequest?(error: Error | null, cursor: unknown): void;
    request?(error: Error | null, cursor: unknown, response: { code: number } | undefined): void;
    script?(error: Error | null, cursor: unknown): void;
    done(error: Error | null): void;
  }
  export interface Run {
    start(callbacks: Callbacks): void;
    abort(): void;
  }
  export class Runner {
    public run(
      collection: unknown,
      options: Record<string, unknown>,
      callback: (error: Error | null, run: Run) => void,
    ): void;
  }
  const runtime: { Runner: typeof Runner };
  export default runtime;
}

declare module 'postman-collection' {
  export type Collection = object;
  const collection: { Collection: new (definition: unknown) => Collection };
  export default collection;
}
