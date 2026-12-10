import { createClient, type Invoke } from '@api-client/ipc';
import {
  certificatesChooseFileChannel,
  certificatesListChannel,
  certificatesRemoveChannel,
  certificatesSaveChannel,
  type CertificateEntry,
} from '../../../shared/certificate-channels.js';

export type { CertificateEntry };

/** What a person fills in for a client certificate; on an edit a passphrase left out keeps the stored one. */
export interface CertificateForm {
  readonly host: string;
  readonly port?: number;
  readonly crtPath?: string;
  readonly keyPath?: string;
  readonly pfxPath?: string;
  readonly passphrase?: string;
}

type CertificateOutcome =
  { readonly ok: true; readonly certificate: CertificateEntry } | { readonly ok: false; readonly problem: string };

/** The client certificates of the open session, as plain functions. */
export interface CertificatesApi {
  list(): Promise<readonly CertificateEntry[]>;
  /** Adds a certificate, or replaces the one `id` names. */
  save(form: CertificateForm, id?: string): Promise<CertificateOutcome>;
  remove(id: string): Promise<boolean>;
  /** Asks for a file; undefined when the user cancels. */
  chooseFile(): Promise<string | undefined>;
}

export function createCertificatesApi(invoke: Invoke): CertificatesApi {
  const call = createClient(invoke);
  return {
    list: async () => (await call(certificatesListChannel, {})).certificates,
    save: (form, id) => call(certificatesSaveChannel, id === undefined ? form : { ...form, id }),
    remove: async (id) => (await call(certificatesRemoveChannel, { id })).removed,
    chooseFile: async () => (await call(certificatesChooseFileChannel, {})).path,
  };
}
