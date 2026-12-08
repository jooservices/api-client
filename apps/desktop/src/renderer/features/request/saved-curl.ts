import { exportCurl } from '@api-client/interop';
import { parseSavedRequest, type BodyError } from '@api-client/requests';
import type { Outcome } from '../collections/api.js';
import type { SavedApi } from './saved-api.js';

/** The saved request as a cURL command (FR-INT-02-1), or the reason it cannot be one. */
export async function curlOfSaved(saved: SavedApi, id: string): Promise<Outcome<string>> {
  const read = await saved.read(id);
  if (!read.ok) return read;
  const request = read.value.content === undefined ? undefined : parseSavedRequest(read.value.content);
  if (request === undefined) return { ok: false, message: 'The request has no saved content.' };
  try {
    return { ok: true, value: exportCurl(request) };
  } catch (error) {
    // Exporting only fails for GraphQL variables that are not JSON.
    return { ok: false, message: (error as BodyError).message };
  }
}
