import { withBody, withHeaders, withUrl, type Body, type HttpRequest, type Param } from '@api-client/requests';

/** The fields of a saved request that find and replace reaches. */
export type RequestField = 'url' | 'headers' | 'body';

type Visit = (text: string) => string;

const mapRows = (rows: readonly Param[], visit: Visit): Param[] =>
  rows.map((row) => ({ ...row, key: visit(row.key), value: visit(row.value) }));

/** The body with every text of it passed through `visit`: raw text, GraphQL, form rows and text parts of form-data. */
function mapBody(body: Body, visit: Visit): Body {
  switch (body.mode) {
    case 'raw':
      return { ...body, text: visit(body.text) };
    case 'graphql':
      return { ...body, query: visit(body.query), variables: visit(body.variables) };
    case 'urlEncoded':
      return { ...body, rows: mapRows(body.rows, visit) };
    case 'formData':
      return {
        ...body,
        fields: body.fields.map((field) =>
          field.kind === 'text' ? { ...field, key: visit(field.key), value: visit(field.value) } : field,
        ),
      };
    case 'binary':
    case 'none':
      return body;
  }
}

/** The request with every text of the field passed through `visit`, in the order the field lists them. */
export function mapField(request: HttpRequest, field: RequestField, visit: Visit): HttpRequest {
  switch (field) {
    case 'url':
      return withUrl(request, visit(request.url));
    case 'headers':
      return withHeaders(request, mapRows(request.headers, visit));
    case 'body':
      return withBody(request, mapBody(request.body, visit));
  }
}

/** Every text of the field: what find looks through. */
export function fieldTexts(request: HttpRequest, field: RequestField): string[] {
  const texts: string[] = [];
  mapField(request, field, (text) => {
    texts.push(text);
    return text;
  });
  return texts;
}
