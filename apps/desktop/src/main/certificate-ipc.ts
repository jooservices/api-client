import type { Router } from '@api-client/ipc';
import {
  CertificateNotFoundError,
  InvalidCertificateError,
  loadTlsMaterial,
  type Certificates,
  type ReadFile,
  type TlsMaterialData,
} from '@api-client/network';
import type { SettingsService } from '@api-client/settings';
import {
  certificatesChooseFileChannel,
  certificatesListChannel,
  certificatesRemoveChannel,
  certificatesSaveChannel,
} from '../shared/certificate-channels.js';
import type { ExecutionHost } from './execution-ipc.js';

/** The CA file and the client certificates of a send, read from the machine; none when there is nothing to use. */
export type TlsResolver = () => Promise<TlsMaterialData | undefined>;

/**
 * What the handshake of a send needs: the CA file when "CA certificates" is on, and every client certificate of the
 * profile with its files read. A window without an open session sends without certificates. A file that cannot be
 * used makes this fail, and the send reports it.
 */
export function createTlsResolver(
  certificates: Certificates,
  settings: SettingsService,
  profileId: () => string | undefined,
  readFile: ReadFile,
): TlsResolver {
  return async () => {
    const profile = profileId();
    if (profile === undefined) return undefined;
    const values = settings.get(profile);
    const path = String(values['certificates.caPath'] ?? '').trim();
    const caPath = values['certificates.caEnabled'] === true && path !== '' ? path : undefined;
    const clients = certificates.secrets(profile);
    if (caPath === undefined && clients.length === 0) return undefined;
    return loadTlsMaterial(readFile, { caPath, clients });
  };
}

/** Runs a change a person typed; a certificate that is not valid answers with its problem. */
function attempt<T>(
  work: () => T,
): { ok: true; value: T } | { ok: false; problem: InvalidCertificateError['problem'] } {
  try {
    return { ok: true, value: work() };
  } catch (error) {
    if (error instanceof InvalidCertificateError) return { ok: false, problem: error.problem };
    throw error;
  }
}

/** Registers Settings > Certificates: the list, add and edit, remove, and the file dialog for the three kinds of file. */
export function registerCertificateChannels(
  router: Router,
  certificates: Certificates,
  host: ExecutionHost,
  profileId: () => string,
): void {
  router.register(certificatesListChannel, () => Promise.resolve({ certificates: certificates.list(profileId()) }));
  router.register(certificatesSaveChannel, ({ id, ...input }) => {
    const saved = attempt(() =>
      id === undefined ? certificates.add(profileId(), input) : certificates.update(profileId(), id, input),
    );
    return Promise.resolve(
      saved.ok ? { ok: true as const, certificate: saved.value } : { ok: false as const, problem: saved.problem },
    );
  });
  router.register(certificatesRemoveChannel, ({ id }) => {
    try {
      certificates.remove(profileId(), id);
      return Promise.resolve({ removed: true });
    } catch (error) {
      if (error instanceof CertificateNotFoundError) return Promise.resolve({ removed: false });
      throw error;
    }
  });
  router.register(certificatesChooseFileChannel, async () => {
    const [path] = await host.chooseFiles(false);
    return path === undefined ? {} : { path };
  });
}
