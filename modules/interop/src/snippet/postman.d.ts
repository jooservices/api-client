declare module 'postman-collection/lib/collection/request' {
  export const Request: new (definition: unknown) => object;
}

declare module 'postman-code-generators' {
  interface Language {
    readonly key: string;
    readonly label: string;
    readonly syntax_mode: string;
    readonly variants: readonly { readonly key: string }[];
  }
  const generators: {
    getLanguageList(): Language[];
    convert(
      language: string,
      variant: string,
      request: unknown,
      options: Readonly<Record<string, unknown>>,
      callback: (error: unknown, snippet: string) => void,
    ): void;
  };
  export default generators;
}
