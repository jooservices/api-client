declare module 'postman-collection' {
  export type Collection = object;
  export interface VariableScope {
    replaceIn(template: string): string;
  }
  const collection: {
    readonly Collection: new (definition: unknown) => Collection;
    readonly VariableScope: new (definition?: unknown) => VariableScope;
  };
  export default collection;
}
