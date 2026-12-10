// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCertificatesApi, type CertificateEntry, type CertificatesApi } from './api.js';
import { ClientCertificates } from './certificates-tab.js';

afterEach(cleanup);

const ENTRY: CertificateEntry = {
  id: 'c1',
  host: 'api.test',
  port: 8443,
  crtPath: '/c.crt',
  keyPath: '/c.key',
  hasPassphrase: true,
};

interface Fake extends CertificatesApi {
  readonly saved: { form: unknown; id: string | undefined }[];
  readonly removed: string[];
}

function fake(entries: CertificateEntry[] = [ENTRY], extra: Partial<CertificatesApi> = {}): Fake {
  const saved: Fake['saved'] = [];
  const removed: string[] = [];
  return {
    saved,
    removed,
    list: () => Promise.resolve(entries),
    save: (form, id) => {
      saved.push({ form, id });
      return Promise.resolve({ ok: true, certificate: ENTRY });
    },
    remove: (id) => {
      removed.push(id);
      return Promise.resolve(true);
    },
    chooseFile: () => Promise.resolve('/chosen/file.pem'),
    ...extra,
  };
}

const show = (api: CertificatesApi): void => {
  render(<ClientCertificates api={api} />);
};

describe('client certificates in the settings', () => {
  it('Given certificates, when the tab opens, then each is listed with its host, port, files and whether it has a passphrase', async () => {
    show(fake());
    expect(await screen.findByText('api.test')).toBeTruthy();
    expect(screen.getByText(/:8443 \/c\.crt, \/c\.key/)).toBeTruthy();
    expect(screen.getByText('Passphrase set')).toBeTruthy();
  });

  it('Given no certificate, when the tab opens, then it says so, and a certificate on any port with a PFX file is listed without a passphrase', async () => {
    show(fake([]));
    expect(await screen.findByText('No client certificate yet.')).toBeTruthy();
    cleanup();
    show(fake([{ id: 'c2', host: 'x.test', pfxPath: '/x.pfx', hasPassphrase: false }]));
    expect(await screen.findByText(/any port \/x\.pfx/)).toBeTruthy();
    expect(screen.queryByText('Passphrase set')).toBeNull();
  });

  it('Given the list cannot be loaded, when the tab opens, then it says so', async () => {
    show(fake([], { list: () => Promise.reject(new Error('no')) }));
    expect(await screen.findByText('The certificates could not be loaded.')).toBeTruthy();
  });

  it('Given the list is loading, when the tab opens, then it says it is loading', () => {
    show(fake([], { list: () => new Promise(() => undefined) }));
    expect(screen.getByText('Loading certificates')).toBeTruthy();
  });

  it('Given Add Certificate, when a host, a port, files and a passphrase are filled in and saved, then they are sent and the list is read again', async () => {
    const api = fake([]);
    const list = vi.spyOn(api, 'list');
    show(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Certificate' }));
    fireEvent.change(screen.getByLabelText('Host'), { target: { value: 'api.test' } });
    fireEvent.change(screen.getByLabelText('Port (optional)'), { target: { value: '8443' } });
    fireEvent.change(screen.getByLabelText('CRT file'), { target: { value: '/c.crt' } });
    fireEvent.change(screen.getByLabelText('KEY file'), { target: { value: '/c.key' } });
    fireEvent.change(screen.getByLabelText('PFX file'), { target: { value: ' ' } });
    fireEvent.change(screen.getByLabelText('PFX file'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Passphrase'), { target: { value: 'pw' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save certificate' }));
    await waitFor(() => {
      expect(api.saved).toEqual([
        {
          form: { host: 'api.test', port: 8443, crtPath: '/c.crt', keyPath: '/c.key', passphrase: 'pw' },
          id: undefined,
        },
      ]);
    });
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByLabelText('Host')).toBeNull();
  });

  it('Given the Browse buttons, when a file is chosen for each field, then the path is filled in, and a cancelled dialog changes nothing', async () => {
    const api = fake([]);
    show(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Certificate' }));
    for (const [label, field] of [
      ['CRT file', 'CRT file'],
      ['KEY file', 'KEY file'],
      ['PFX file', 'PFX file'],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: `Browse ${label}` }));
      await waitFor(() => {
        expect(screen.getByLabelText<HTMLInputElement>(field).value).toBe('/chosen/file.pem');
      });
    }
    cleanup();
    show(fake([], { chooseFile: () => Promise.resolve(undefined) }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add Certificate' }));
    fireEvent.click(screen.getByRole('button', { name: 'Browse CRT file' }));
    await Promise.resolve();
    expect(screen.getByLabelText<HTMLInputElement>('CRT file').value).toBe('');
  });

  it('Given a refused certificate, when it is saved, then the problem is shown and the form stays open', async () => {
    const api = fake([], { save: () => Promise.resolve({ ok: false, problem: 'DUPLICATE' }) });
    show(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Certificate' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save certificate' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'There is already a certificate for this host and port.',
    );
    expect(screen.getByLabelText('Host')).toBeTruthy();
  });

  it('Given Edit, when the passphrase is left empty, then the stored one is kept; the certificate is saved under its id', async () => {
    const api = fake();
    show(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit api.test' }));
    expect(screen.getByLabelText<HTMLInputElement>('Host').value).toBe('api.test');
    expect(screen.getByLabelText<HTMLInputElement>('Port (optional)').value).toBe('8443');
    expect(screen.getByText('Leave empty to keep the stored passphrase.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save certificate' }));
    await waitFor(() => {
      expect(api.saved[0]).toEqual({
        form: { host: 'api.test', port: 8443, crtPath: '/c.crt', keyPath: '/c.key' },
        id: 'c1',
      });
    });
  });

  it('Given Edit with "Remove the stored passphrase", when it is saved, then an empty passphrase is sent', async () => {
    const api = fake();
    show(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit api.test' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remove the stored passphrase' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save certificate' }));
    await waitFor(() => {
      expect(api.saved[0]?.form).toMatchObject({ passphrase: '' });
    });
  });

  it('Given the form of a PFX certificate without a stored passphrase, when it is edited and saved, then there is no option to remove a passphrase and the PFX file is sent', async () => {
    const api = fake([{ id: 'c2', host: 'x.test', pfxPath: '/x.pfx', hasPassphrase: false }]);
    show(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit x.test' }));
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('PFX file').value).toBe('/x.pfx');
    fireEvent.click(screen.getByRole('button', { name: 'Save certificate' }));
    await waitFor(() => {
      expect(api.saved[0]).toEqual({ form: { host: 'x.test', pfxPath: '/x.pfx' }, id: 'c2' });
    });
  });

  it('Given a form that is open, when Cancel is pressed, then it closes without saving', async () => {
    const api = fake();
    show(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit api.test' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText('Host')).toBeNull();
    expect(api.saved).toEqual([]);
  });

  it('Given Remove, when it is pressed, then the certificate is removed and the list is read again', async () => {
    const api = fake();
    const list = vi.spyOn(api, 'list');
    show(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove api.test' }));
    await waitFor(() => {
      expect(api.removed).toEqual(['c1']);
      expect(list).toHaveBeenCalledTimes(2);
    });
  });
});

describe('the certificates api', () => {
  it('Given the channels, when each call is made, then it uses its channel and returns the answer', async () => {
    const seen: [string, unknown][] = [];
    const invoke: Invoke = (channel, request) => {
      seen.push([channel, request]);
      const answers: Record<string, unknown> = {
        'certificates.list': { certificates: [ENTRY] },
        'certificates.save': { ok: true, certificate: ENTRY },
        'certificates.remove': { removed: true },
        'certificates.chooseFile': { path: '/p' },
      };
      return Promise.resolve({ ok: true, value: answers[channel] }) as never;
    };
    const api = createCertificatesApi(invoke);
    expect(await api.list()).toEqual([ENTRY]);
    expect(await api.save({ host: 'a.test', pfxPath: '/a.pfx' })).toEqual({ ok: true, certificate: ENTRY });
    expect(await api.save({ host: 'a.test', pfxPath: '/a.pfx' }, 'c1')).toEqual({ ok: true, certificate: ENTRY });
    expect(await api.remove('c1')).toBe(true);
    expect(await api.chooseFile()).toBe('/p');
    expect(seen.map(([channel]) => channel)).toEqual([
      'certificates.list',
      'certificates.save',
      'certificates.save',
      'certificates.remove',
      'certificates.chooseFile',
    ]);
    expect(seen[2]?.[1]).toEqual({ host: 'a.test', pfxPath: '/a.pfx', id: 'c1' });
  });
});
