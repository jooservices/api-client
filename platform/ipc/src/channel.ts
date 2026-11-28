import type { ZodType } from 'zod';

export interface Channel<Req, Res> {
  readonly name: string;
  readonly request: ZodType<Req>;
  readonly response: ZodType<Res>;
}

/** A named IPC channel with the schemas of its request and response (architecture section 11.1). */
export function defineChannel<Req, Res>(
  name: string,
  request: ZodType<Req>,
  response: ZodType<Res>,
): Channel<Req, Res> {
  return { name, request, response };
}
