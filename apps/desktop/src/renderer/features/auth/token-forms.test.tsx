// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthApi, AuthConfigView } from './api.js';
import { AuthProvider } from './context.js';
import { AUTH_FORMS } from './forms.js';
import { AsapForm } from './token-forms.js';

afterEach(cleanup);

const api = (chooseKeyFile: AuthApi['chooseKeyFile']): AuthApi => ({
  types: () => Promise.resolve([]),
  get: () => Promise.resolve({ type: 'inherit', fields: {} }),
  set: (_owner, _workspace, config) => Promise.resolve({ ok: true as const, config }),
  effective: () => Promise.resolve({ source: 'none' as const, headers: [] }),
  chooseKeyFile,
});

function show(config: AuthConfigView, onChange = vi.fn(), keyFile?: AuthApi): ReturnType<typeof render> {
  const Form = AUTH_FORMS[config.type];
  if (Form === undefined) throw new Error('No form.');
  const form = <Form fields={config.fields} onChange={onChange} />;
  return render(
    keyFile === undefined ? form : <AuthProvider value={{ api: keyFile, openParent: vi.fn() }}>{form}</AuthProvider>,
  );
}

describe('the JWT Bearer form', () => {
  it('Given no fields, then HS256 with the header placement and the prefix Bearer are shown', () => {
    show({ type: 'jwt', fields: {} });
    expect(screen.getByLabelText<HTMLSelectElement>('Algorithm').value).toBe('HS256');
    expect(screen.getByLabelText<HTMLInputElement>('Secret').type).toBe('password');
    expect(screen.getByLabelText<HTMLSelectElement>('Add JWT token to').value).toBe('header');
    expect(screen.getByLabelText<HTMLInputElement>('Request header prefix').value).toBe('Bearer');
    expect(screen.queryByLabelText('Private key')).toBeNull();
    expect(screen.queryByLabelText('Query param key')).toBeNull();
    expect(screen.getAllByRole('option')).toHaveLength(14);
  });

  it('Given an HS algorithm, then each field reports its change and the Base64 box toggles', () => {
    const onChange = vi.fn();
    show({ type: 'jwt', fields: { secret: 's' } }, onChange);
    fireEvent.change(screen.getByLabelText('Algorithm'), { target: { value: 'HS512' } });
    expect(onChange).toHaveBeenLastCalledWith({ secret: 's', algorithm: 'HS512' });
    fireEvent.change(screen.getByLabelText('Secret'), { target: { value: 'new' } });
    expect(onChange).toHaveBeenLastCalledWith({ secret: 'new' });
    const box = screen.getByLabelText<HTMLInputElement>('Secret Base64 encoded');
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    expect(onChange).toHaveBeenLastCalledWith({ secret: 's', isSecretBase64Encoded: 'true' });
    fireEvent.change(screen.getByLabelText('JWT headers (JSON)'), { target: { value: '{"typ":"JWT"}' } });
    expect(onChange).toHaveBeenLastCalledWith({ secret: 's', header: '{"typ":"JWT"}' });
    fireEvent.change(screen.getByLabelText('Payload (JSON)'), { target: { value: '{"a":1}' } });
    expect(onChange).toHaveBeenLastCalledWith({ secret: 's', payload: '{"a":1}' });
    fireEvent.change(screen.getByLabelText('Request header prefix'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ secret: 's', headerPrefix: '' });
  });

  it('Given the box is already on, then it is shown checked and can be switched off', () => {
    const onChange = vi.fn();
    show({ type: 'jwt', fields: { isSecretBase64Encoded: 'true' } }, onChange);
    const box = screen.getByLabelText<HTMLInputElement>('Secret Base64 encoded');
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(onChange).toHaveBeenLastCalledWith({ isSecretBase64Encoded: 'false' });
  });

  it('Given a key algorithm, then the private key is asked for in a masked area that can be shown', () => {
    show({ type: 'jwt', fields: { algorithm: 'ES256', privateKey: 'PEM' } });
    expect(screen.queryByLabelText('Secret')).toBeNull();
    const area = screen.getByLabelText<HTMLTextAreaElement>('Private key');
    expect(area.value).toBe('PEM');
    expect(area.dataset['masked']).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Show Private key' }));
    expect(area.dataset['masked']).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Hide Private key' }));
    expect(area.dataset['masked']).toBe('true');
    expect(screen.queryByRole('button', { name: 'Choose key file' })).toBeNull();
  });

  it('Given Query Params, then the query key replaces the prefix and defaults to token', () => {
    const onChange = vi.fn();
    show({ type: 'jwt', fields: { addTokenTo: 'queryParam' } }, onChange);
    expect(screen.queryByLabelText('Request header prefix')).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Query param key').value).toBe('token');
    fireEvent.change(screen.getByLabelText('Query param key'), { target: { value: 'jwt' } });
    expect(onChange).toHaveBeenLastCalledWith({ addTokenTo: 'queryParam', queryParamKey: 'jwt' });
    fireEvent.change(screen.getByLabelText('Add JWT token to'), { target: { value: 'header' } });
    expect(onChange).toHaveBeenLastCalledWith({ addTokenTo: 'header' });
  });

  it('Given the fields are set, then they show their values', () => {
    show({
      type: 'jwt',
      fields: { header: 'H', payload: 'P', headerPrefix: 'Token', algorithm: 'RS256', privateKey: 'K' },
    });
    expect(screen.getByLabelText<HTMLTextAreaElement>('JWT headers (JSON)').value).toBe('H');
    expect(screen.getByLabelText<HTMLTextAreaElement>('Payload (JSON)').value).toBe('P');
    expect(screen.getByLabelText<HTMLInputElement>('Request header prefix').value).toBe('Token');
  });
});

describe('the ASAP form', () => {
  it('Given no fields, then RS256 is chosen, only key algorithms are offered and the fields are empty', () => {
    show({ type: 'asap', fields: {} });
    expect(screen.getByLabelText<HTMLSelectElement>('Algorithm').value).toBe('RS256');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'RS256',
      'RS384',
      'RS512',
      'PS256',
      'PS384',
      'PS512',
      'ES256',
      'ES384',
      'ES512',
    ]);
    for (const label of ['Issuer', 'Audience', 'Key ID', 'Subject', 'Expiry (seconds)']) {
      expect(screen.getByLabelText<HTMLInputElement>(label).value).toBe('');
    }
    expect(screen.getByLabelText<HTMLTextAreaElement>('Additional claims (JSON)').value).toBe('');
  });

  it('Given the fields are edited, then each reports its change', () => {
    const onChange = vi.fn();
    show({ type: 'asap', fields: { iss: 'i' } }, onChange);
    const edits: [string, string, Record<string, string>][] = [
      ['Algorithm', 'ES384', { iss: 'i', alg: 'ES384' }],
      ['Issuer', 'me', { iss: 'me' }],
      ['Audience', 'you', { iss: 'i', aud: 'you' }],
      ['Key ID', 'k/1', { iss: 'i', kid: 'k/1' }],
      ['Private key', 'PEM', { iss: 'i', privateKey: 'PEM' }],
      ['Subject', 'sub', { iss: 'i', sub: 'sub' }],
      ['Additional claims (JSON)', '{"a":1}', { iss: 'i', claims: '{"a":1}' }],
      ['Expiry (seconds)', '60', { iss: 'i', exp: '60' }],
    ];
    for (const [label, value, expected] of edits) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
      expect(onChange).toHaveBeenLastCalledWith(expected);
    }
  });
});

describe('the private key file', () => {
  it('Given the window has an authorization API, then a chosen file fills the key and a cancel leaves it', async () => {
    const onChange = vi.fn();
    const chooseKeyFile = vi
      .fn<AuthApi['chooseKeyFile']>()
      .mockResolvedValueOnce('KEY TEXT')
      .mockResolvedValueOnce(undefined);
    show({ type: 'asap', fields: { iss: 'i' } }, onChange, api(chooseKeyFile));
    fireEvent.click(screen.getByRole('button', { name: 'Choose key file' }));
    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith({ iss: 'i', privateKey: 'KEY TEXT' });
    });
    onChange.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Choose key file' }));
    await waitFor(() => {
      expect(chooseKeyFile).toHaveBeenCalledTimes(2);
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Given the file cannot be read, then a message is shown and the key is left as it was', async () => {
    const onChange = vi.fn();
    const chooseKeyFile = vi.fn<AuthApi['chooseKeyFile']>().mockRejectedValue(new Error('unreadable'));
    show({ type: 'asap', fields: { privateKey: 'OLD' } }, onChange, api(chooseKeyFile));
    fireEvent.click(screen.getByRole('button', { name: 'Choose key file' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The key file could not be read.');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText<HTMLTextAreaElement>('Private key').value).toBe('OLD');
  });

  it('Given another field is edited while the file is read, then the key is applied to the latest fields', async () => {
    let finish: (text: string) => void = () => undefined;
    const chooseKeyFile = vi.fn<AuthApi['chooseKeyFile']>(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    const onChange = vi.fn();
    const environment = api(chooseKeyFile);
    const form = (fields: Record<string, string>): ReactNode => (
      <AuthProvider value={{ api: environment, openParent: vi.fn() }}>
        <AsapForm fields={fields} onChange={onChange} />
      </AuthProvider>
    );
    const view = render(form({ iss: 'old' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose key file' }));
    view.rerender(form({ iss: 'new' }));
    finish('KEY');
    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith({ iss: 'new', privateKey: 'KEY' });
    });
  });

  it('Given the form is gone before the file is read, then nothing is applied', async () => {
    let finish: (text: string) => void = () => undefined;
    const chooseKeyFile = vi.fn<AuthApi['chooseKeyFile']>(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    const onChange = vi.fn();
    const view = show({ type: 'asap', fields: {} }, onChange, api(chooseKeyFile));
    fireEvent.click(screen.getByRole('button', { name: 'Choose key file' }));
    view.unmount();
    finish('KEY');
    await Promise.resolve();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Given the form is gone before the file fails to read, then nothing happens', async () => {
    let fail: (reason: Error) => void = () => undefined;
    const chooseKeyFile = vi.fn<AuthApi['chooseKeyFile']>(
      () =>
        new Promise<string>((_resolve, reject) => {
          fail = reject;
        }),
    );
    const view = show({ type: 'asap', fields: {} }, vi.fn(), api(chooseKeyFile));
    fireEvent.click(screen.getByRole('button', { name: 'Choose key file' }));
    view.unmount();
    fail(new Error('unreadable'));
    await Promise.resolve();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Given JWT with a key algorithm, then the same button is offered', () => {
    show(
      { type: 'jwt', fields: { algorithm: 'PS256' } },
      vi.fn(),
      api(() => Promise.resolve(undefined)),
    );
    expect(screen.getByRole('button', { name: 'Choose key file' })).toBeTruthy();
  });
});
