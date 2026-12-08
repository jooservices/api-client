import type { Header, SendInput } from '@api-client/execution';
import { serializeBody, type BodyIo, type SerializedBody } from '@api-client/requests';
import type { SendInputMessage } from '../shared/execution-channels.js';

/** The Content-Type and the Content-Length that the body sets, for the ones the user did not write themselves. */
function bodyHeaders(serialized: SerializedBody | undefined, generated: SendInputMessage['generated']): Header[] {
  if (serialized === undefined || generated === undefined) return [];
  return [
    ...(generated.contentType && serialized.contentType !== undefined
      ? [{ name: 'Content-Type', value: serialized.contentType }]
      : []),
    ...(generated.contentLength ? [{ name: 'Content-Length', value: String(serialized.bytes.length) }] : []),
  ];
}

/**
 * The input of the executor for a message of the window: the body is turned into bytes (files are read here, in the
 * main process) and the headers that the body sets are added.
 */
export async function prepareSend(message: SendInputMessage, io: BodyIo): Promise<SendInput> {
  const { auth, body, generated, headers, http, timeoutMs, verifyTls } = message;
  const serialized = body === undefined ? undefined : await serializeBody(body, io);
  return {
    requestId: message.requestId,
    method: message.method,
    url: message.url,
    headers: [...headers, ...bodyHeaders(serialized, generated)],
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
    ...(verifyTls === undefined ? {} : { verifyTls }),
    ...(http === undefined ? {} : { http }),
    ...(auth === undefined ? {} : { auth }),
    ...(serialized === undefined ? {} : { body: serialized.bytes }),
  };
}

/** `prepareSend` that reports a body that cannot be made (a file that cannot be read, bad variables) instead of throwing. */
export async function tryPrepareSend(
  message: SendInputMessage,
  io: BodyIo,
): Promise<{ readonly input: SendInput } | { readonly failure: string }> {
  try {
    return { input: await prepareSend(message, io) };
  } catch (error) {
    return { failure: error instanceof Error ? error.message : String(error) };
  }
}
