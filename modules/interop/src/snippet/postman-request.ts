import { graphqlJson, type Body, type FormField, type Param } from '@api-client/requests';
import type { SnippetRequest } from './types.js';

const usable = (row: Param): boolean => row.enabled && row.key !== '';

function formField(field: FormField): object {
  if (field.kind === 'file') {
    return {
      key: field.key,
      type: 'file',
      src: field.files.length === 1 ? field.files[0] : [...field.files],
      ...(field.contentType === '' ? {} : { contentType: field.contentType }),
    };
  }
  return {
    key: field.key,
    type: 'text',
    value: field.value,
    ...(field.contentType === '' ? {} : { contentType: field.contentType }),
  };
}

/** The body in the shape of the Postman collection format, which is what the generators read. */
function bodyDefinition(body: Body): object | undefined {
  switch (body.mode) {
    case 'none':
      return undefined;
    case 'raw':
      return { mode: 'raw', raw: body.text, options: { raw: { language: body.language } } };
    case 'urlEncoded':
      return {
        mode: 'urlencoded',
        urlencoded: body.rows.filter(usable).map(({ key, value }) => ({ key, value })),
      };
    case 'formData':
      return { mode: 'formdata', formdata: body.fields.filter(usable).map(formField) };
    case 'binary':
      return { mode: 'file', file: { src: body.path } };
    case 'graphql':
      return {
        mode: 'raw',
        raw: graphqlJson(body.query, body.variables),
        options: { raw: { language: 'json' } },
      };
  }
}

/** The request as a Postman collection format request definition; a GraphQL body whose variables are not JSON throws. */
export function postmanDefinition(request: SnippetRequest): object {
  const body = bodyDefinition(request.body);
  return {
    method: request.method,
    url: request.url,
    header: request.headers.map(({ name, value }) => ({ key: name, value })),
    ...(body === undefined ? {} : { body }),
  };
}
