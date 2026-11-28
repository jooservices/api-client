import type { Body } from '@api-client/requests';
import { z } from 'zod';

const param = z.object({ enabled: z.boolean(), key: z.string(), value: z.string(), description: z.string() });

const field = z.object({
  enabled: z.boolean(),
  key: z.string(),
  kind: z.enum(['text', 'file']),
  value: z.string(),
  files: z.array(z.string()).readonly(),
  contentType: z.string(),
  description: z.string(),
});

const version = z.literal(1);

/** The body of a request as it crosses the process boundary; it must stay equal to the `Body` of the requests module. */
export const bodySchema = z.discriminatedUnion('mode', [
  z.object({ schemaVersion: version, mode: z.literal('none') }),
  z.object({ schemaVersion: version, mode: z.literal('formData'), fields: z.array(field).readonly() }),
  z.object({ schemaVersion: version, mode: z.literal('urlEncoded'), rows: z.array(param).readonly() }),
  z.object({
    schemaVersion: version,
    mode: z.literal('raw'),
    language: z.enum(['text', 'javascript', 'json', 'html', 'xml']),
    text: z.string(),
    allowComments: z.boolean(),
  }),
  z.object({ schemaVersion: version, mode: z.literal('binary'), path: z.string() }),
  z.object({ schemaVersion: version, mode: z.literal('graphql'), query: z.string(), variables: z.string() }),
]) satisfies z.ZodType<Body>;
