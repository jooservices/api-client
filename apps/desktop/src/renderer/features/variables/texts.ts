import type { HttpRequest } from '@api-client/requests';

/** The strings of a request that are sent, so that the `{{names}}` in them can be checked. */
export function variableTexts(request: HttpRequest): string[] {
  const sent = (
    rows: readonly { readonly enabled: boolean; readonly key: string; readonly value: string }[],
  ): string[] => rows.filter((row) => row.enabled).flatMap((row) => [row.key, row.value]);
  return [
    request.url,
    ...sent(request.params),
    ...sent(request.headers),
    ...request.pathVariables.map((variable) => variable.value),
    JSON.stringify(request.body),
  ];
}
