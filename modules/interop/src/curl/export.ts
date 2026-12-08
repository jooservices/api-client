import {
  bodyHeaderInfo,
  encodeForm,
  graphqlJson,
  settingsOf,
  urlToSend,
  type Body,
  type FormField,
  type HttpRequest,
  type Param,
} from '@api-client/requests';

/** Bash single quotes hold everything literally; a quote inside is written as `'\''`. */
function quote(text: string): string {
  return `'${text.replace(/'/g, `'\\''`)}'`;
}

const usable = (row: Param): boolean => row.enabled && row.key !== '';

/** The rows of the Headers tab that are sent, then the Content-Type the body sets when no row names one. */
function headerLines(request: HttpRequest): string[] {
  const lines = request.headers.filter(usable).map((row) => `${row.key}: ${row.value}`);
  const generated = bodyHeaderInfo(request.body)?.contentType;
  const named = request.headers.some((row) => usable(row) && row.key.toLowerCase() === 'content-type');
  const switchedOff = request.disabledGenerated.includes('content-type');
  // A multipart body is left to cURL, which writes its own boundary.
  if (generated !== undefined && request.body.mode !== 'formData' && !named && !switchedOff) {
    lines.push(`Content-Type: ${generated}`);
  }
  return lines.map((line) => `-H ${quote(line)}`);
}

function fieldOptions(field: FormField): string[] {
  const type = field.contentType === '' ? '' : `;type=${field.contentType}`;
  if (field.kind === 'file') return field.files.map((path) => `-F ${quote(`${field.key}=@${path}${type}`)}`);
  if (type === '') return [`--form-string ${quote(`${field.key}=${field.value}`)}`];
  return [`-F ${quote(`${field.key}=${field.value}${type}`)}`];
}

/** The options of the body: the text of the body is sent as it is, without `-d` reading `@` or removing line breaks. */
function bodyOptions(body: Body): string[] {
  switch (body.mode) {
    case 'none':
      return [];
    case 'formData':
      return body.fields.filter((field) => field.enabled && field.key !== '').flatMap(fieldOptions);
    case 'urlEncoded':
      return [`--data-raw ${quote(encodeForm(body.rows))}`];
    case 'raw':
      return [`--data-raw ${quote(body.text)}`];
    case 'binary':
      return [`--data-binary ${quote(`@${body.path}`)}`];
    case 'graphql':
      return [`--data-raw ${quote(graphqlJson(body.query, body.variables))}`];
  }
}

/** cURL names the method itself for GET without a body and for POST with one. */
function methodOptions(request: HttpRequest): string[] {
  const hasBody = request.body.mode !== 'none';
  const implied = hasBody ? 'POST' : 'GET';
  return request.method === implied ? [] : [`-X ${quote(request.method)}`];
}

/**
 * The request as a Bash cURL command, one option to a line. Importing the command gives an equivalent request: the same
 * method, URL, headers, body, certificate check and redirect behaviour.
 */
export function exportCurl(request: HttpRequest): string {
  const settings = settingsOf(request);
  const options = [
    ...methodOptions(request),
    ...(settings.followRedirects ? ['-L'] : []),
    ...(settings.verifyTls ? [] : ['-k']),
    ...headerLines(request),
    ...bodyOptions(request.body),
  ];
  return [`curl ${quote(urlToSend(request))}`, ...options].join(' \\\n  ');
}
