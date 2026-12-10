// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { createRequest, type HttpRequest } from '@api-client/requests';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequestEditor } from '../request/request-editor.js';
import { createAuthApi, INHERIT_VIEW, type AuthApi, type AuthConfigView, type AuthTypeView } from './api.js';
import { AuthPanel } from './auth-panel.js';
import { AuthProvider, useAuth } from './context.js';
import { NodeAuth } from './node-auth.js';
import { useAuthTypes, useEffectiveAuth, useStoredAuth } from './use-auth.js';
import { useParentFocus } from './use-parent-focus.js';

afterEach(cleanup);

const TYPE_LABELS = [
  'Inherit auth from parent',
  'No Auth',
  'API Key',
  'Bearer Token',
  'JWT Bearer',
  'Basic Auth',
  'Digest Auth',
  'OAuth 1.0',
  'OAuth 2.0',
  'Hawk Authentication',
  'AWS Signature',
  'NTLM Authentication',
  'Akamai EdgeGrid',
  'ASAP (Atlassian)',
];
const USABLE = ['inherit', 'none', 'apikey', 'basic', 'bearer'];
const TYPES: AuthTypeView[] = TYPE_LABELS.map((label, index) => {
  const id = ['inherit', 'none', 'apikey', 'bearer', 'jwt', 'basic'][index] ?? `type${String(index)}`;
  return {
    id,
    label,
    help: `Help for ${label}.`,
    helpUrl: `https://docs.example/${String(index)}`,
    available: USABLE.includes(id),
    ...(index === 0 ? { inheritOnly: true } : {}),
  };
});

interface Fake {
  readonly api: AuthApi;
  readonly stored: Map<string, AuthConfigView>;
  readonly sets: { ownerId: string; workspaceId: string; config: AuthConfigView }[];
}

/** An in-memory authorization API; `parent` is what an element that inherits would use. */
function fake(parent: { id: string; name: string; kind: string; config: AuthConfigView } | undefined): Fake {
  const stored = new Map<string, AuthConfigView>();
  const sets: Fake['sets'] = [];
  const api: AuthApi = {
    types: () => Promise.resolve(TYPES),
    get: (ownerId) => Promise.resolve(stored.get(ownerId) ?? INHERIT_VIEW),
    set: (ownerId, workspaceId, config) => {
      if (config.type === 'bearer' && config.fields['token'] === 'refuse') {
        return Promise.resolve({ ok: false as const, message: 'Refused.' });
      }
      sets.push({ ownerId, workspaceId, config });
      stored.set(ownerId, config);
      return Promise.resolve({ ok: true as const, config });
    },
    chooseKeyFile: () => Promise.resolve(undefined),
    effective: (own) => {
      const used = own.type === 'inherit' ? parent?.config : own;
      const headers =
        used?.type === 'bearer' ? [{ name: 'Authorization', value: `Bearer ${used.fields['token'] ?? ''}` }] : [];
      if (own.type !== 'inherit') return Promise.resolve({ source: 'own' as const, headers });
      return Promise.resolve(
        parent === undefined
          ? { source: 'none' as const, headers }
          : { source: 'ancestor' as const, provider: { id: parent.id, name: parent.name, kind: parent.kind }, headers },
      );
    },
  };
  return { api, stored, sets };
}

const wrap = (children: ReactNode, api: AuthApi, open = vi.fn()): ReactNode => (
  <>
    <AuthProvider value={{ api, openParent: open }}>{children}</AuthProvider>
  </>
);

describe('the Auth Type dropdown', () => {
  const panel = (config: AuthConfigView, allowInherit: boolean, over: Partial<Parameters<typeof AuthPanel>[0]> = {}) =>
    render(
      <>
        <AuthPanel types={TYPES} config={config} allowInherit={allowInherit} onChange={vi.fn()} {...over} />
      </>,
    );

  it('Given a request, then the dropdown lists every type, each with help text and a link, and only usable types are enabled', () => {
    panel(INHERIT_VIEW, true);
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(14);
    expect(options[0]?.textContent).toBe('Inherit auth from parent');
    expect(options.filter((option) => !(option as HTMLOptionElement).disabled).map((o) => o.textContent)).toEqual([
      'Inherit auth from parent',
      'No Auth',
      'API Key',
      'Bearer Token',
      'Basic Auth',
    ]);
    expect(screen.getByText(/Help for Inherit auth from parent/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Learn more' }).getAttribute('href')).toBe('https://docs.example/0');
  });

  it('Given a collection, then "inherit" is not offered', () => {
    panel({ type: 'none', fields: {} }, false);
    expect(screen.getAllByRole('option')).toHaveLength(13);
    expect(screen.queryByRole('option', { name: 'Inherit auth from parent' })).toBeNull();
    expect(screen.getByText('No authorization is used here.')).toBeTruthy();
  });

  it('Given another type is chosen, then the change is reported with empty fields', () => {
    const onChange = vi.fn();
    panel(INHERIT_VIEW, true, { onChange });
    fireEvent.change(screen.getByLabelText('Auth Type'), { target: { value: 'bearer' } });
    expect(onChange).toHaveBeenCalledWith({ type: 'bearer', fields: {} });
  });

  it('Given a config of a type the list does not know, then no help is shown and no form is offered', () => {
    panel({ type: 'mystery', fields: {} }, true);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('Given a parent that provides auth, then the tab names it and "Edit in parent" opens it', () => {
    const onEditInParent = vi.fn();
    panel(INHERIT_VIEW, true, {
      effective: { source: 'ancestor', provider: { id: 'c1', name: 'Shop', kind: 'collection' }, headers: [] },
      onEditInParent,
    });
    expect(screen.getByText(/Inherits authorization from the collection "Shop"/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit in parent' }));
    expect(onEditInParent).toHaveBeenCalledWith('c1');
  });

  it('Given no parent provides auth, then the tab says so; and a refusal is shown', () => {
    panel(INHERIT_VIEW, true, { effective: { source: 'none', headers: [] }, problem: 'Refused.' });
    expect(screen.getByText(/No parent provides authorization/)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Refused.');
    cleanup();
    panel(INHERIT_VIEW, true, { problem: '' });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Given Bearer, then the token is masked, a reveal toggle shows it and typing reports the field', () => {
    const onChange = vi.fn();
    panel({ type: 'bearer', fields: { token: 'abc' } }, true, { onChange });
    const input = screen.getByLabelText<HTMLInputElement>('Token');
    expect(input.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show Token' }));
    expect(input.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Hide Token' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(input, { target: { value: '{{token}}' } });
    expect(onChange).toHaveBeenCalledWith({ type: 'bearer', fields: { token: '{{token}}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hide Token' }));
    expect(input.type).toBe('password');
  });

  it('Given Basic Auth, then the username is plain, the password is masked and typing reports each field', () => {
    const onChange = vi.fn();
    panel({ type: 'basic', fields: { username: 'u', password: 'p' } }, true, { onChange });
    expect(screen.getByLabelText<HTMLInputElement>('Username').type).toBe('text');
    expect(screen.getByLabelText<HTMLInputElement>('Password').type).toBe('password');
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'me' } });
    expect(onChange).toHaveBeenLastCalledWith({ type: 'basic', fields: { username: 'me', password: 'p' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } });
    expect(onChange).toHaveBeenLastCalledWith({ type: 'basic', fields: { username: 'u', password: 'pw' } });
  });

  it('Given an API key, then Key, Value and Add to report their changes and the place defaults to Header', () => {
    const onChange = vi.fn();
    panel({ type: 'apikey', fields: {} }, true, { onChange });
    expect(screen.getByLabelText<HTMLSelectElement>('Add to').value).toBe('header');
    expect(screen.getByLabelText<HTMLInputElement>('Value').type).toBe('password');
    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'X-Key' } });
    expect(onChange).toHaveBeenLastCalledWith({ type: 'apikey', fields: { key: 'X-Key' } });
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'v' } });
    expect(onChange).toHaveBeenLastCalledWith({ type: 'apikey', fields: { value: 'v' } });
    fireEvent.change(screen.getByLabelText('Add to'), { target: { value: 'query' } });
    expect(onChange).toHaveBeenLastCalledWith({ type: 'apikey', fields: { in: 'query' } });
  });

  it('Given an API key with every field set, then the fields show their values', () => {
    panel({ type: 'apikey', fields: { key: 'k', value: 'v', in: 'query' } }, true);
    expect(screen.getByLabelText<HTMLInputElement>('Key').value).toBe('k');
    expect(screen.getByLabelText<HTMLInputElement>('Value').value).toBe('v');
    expect(screen.getByLabelText<HTMLSelectElement>('Add to').value).toBe('query');
  });

  it('Given a Basic Auth without fields, then both are empty', () => {
    panel({ type: 'basic', fields: {} }, true);
    expect(screen.getByLabelText<HTMLInputElement>('Username').value).toBe('');
  });

  it('Given a bearer without a token field, then the field is empty', () => {
    panel({ type: 'bearer', fields: {} }, true);
    expect(screen.getByLabelText<HTMLInputElement>('Token').value).toBe('');
  });
});

describe('the Authorization tab of a collection and a folder', () => {
  it('Given a collection never configured, then it shows No Auth; choosing Bearer saves it in the workspace', async () => {
    const rig = fake(undefined);
    render(wrap(<NodeAuth ownerId="c1" workspaceId="w1" isFolder={false} />, rig.api));
    const select = await screen.findByLabelText<HTMLSelectElement>('Auth Type');
    expect(select.value).toBe('none');
    fireEvent.change(select, { target: { value: 'bearer' } });
    fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'tok' } });
    await waitFor(() => {
      expect(rig.stored.get('c1')).toEqual({ type: 'bearer', fields: { token: 'tok' } });
    });
    expect(rig.sets.at(-1)?.workspaceId).toBe('w1');
  });

  it('Given a folder, then it inherits by default and names the parent that provides auth', async () => {
    const rig = fake({
      id: 'c1',
      name: 'Shop',
      kind: 'collection',
      config: { type: 'bearer', fields: { token: 'p' } },
    });
    const open = vi.fn();
    render(wrap(<NodeAuth ownerId="f1" workspaceId="w1" isFolder />, rig.api, open));
    expect((await screen.findByLabelText<HTMLSelectElement>('Auth Type')).value).toBe('inherit');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit in parent' }));
    expect(open).toHaveBeenCalledWith('c1');
  });

  it('Given a refused configuration, then the problem is shown', async () => {
    const rig = fake(undefined);
    render(wrap(<NodeAuth ownerId="c1" workspaceId="w1" isFolder={false} />, rig.api));
    fireEvent.change(await screen.findByLabelText('Auth Type'), { target: { value: 'bearer' } });
    fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'refuse' } });
    expect((await screen.findByRole('alert')).textContent).toBe('Refused.');
  });

  it('Given a collection that was configured as inheriting before, then it shows No Auth; without a window API nothing is shown', async () => {
    const rig = fake(undefined);
    rig.stored.set('c1', INHERIT_VIEW);
    const { container, unmount } = render(wrap(<NodeAuth ownerId="c1" workspaceId="w1" isFolder={false} />, rig.api));
    expect((await screen.findByLabelText<HTMLSelectElement>('Auth Type')).value).toBe('none');
    unmount();
    const bare = render(
      <>
        <NodeAuth ownerId="c1" workspaceId="w1" isFolder={false} />
      </>,
    );
    expect(bare.container.textContent).toBe('');
    expect(container).toBeTruthy();
  });
});

function Editor({
  api,
  target,
  initial = createRequest('http'),
}: {
  readonly api: AuthApi;
  readonly target: { elementId?: string; workspaceId?: string } | undefined;
  readonly initial?: HttpRequest;
}): ReactNode {
  const [request, setRequest] = useState<HttpRequest>({ ...initial, url: 'https://api.example.com/v1' });
  return wrap(
    <RequestEditor
      request={request}
      customMethods={[]}
      onChange={setRequest}
      onRememberMethod={() => undefined}
      authTarget={target}
    />,
    api,
  );
}

describe('the Authorization tab of a request', () => {
  it('Given a collection with Bearer and a request that inherits, then the tab names the parent and the hidden headers show the generated header with origin Authorization', async () => {
    const rig = fake({
      id: 'c1',
      name: 'Shop',
      kind: 'collection',
      config: { type: 'bearer', fields: { token: 'p' } },
    });
    render(<Editor api={rig.api} target={{ elementId: 'r1', workspaceId: 'w1' }} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Authorization' }));
    expect(await screen.findByText(/Inherits authorization from the collection "Shop"/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /^Headers/ }));
    fireEvent.click(screen.getByLabelText('Hidden headers'));
    const row = (await screen.findByText('Bearer p')).closest('tr');
    expect(row?.textContent).toContain('Authorization');
    expect(row?.textContent).toContain('Authorization tab');
  });

  it('Given the request chooses Bearer, then it overrides the parent and is saved for the saved request', async () => {
    const rig = fake({
      id: 'c1',
      name: 'Shop',
      kind: 'collection',
      config: { type: 'bearer', fields: { token: 'p' } },
    });
    render(<Editor api={rig.api} target={{ elementId: 'r1', workspaceId: 'w1' }} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Authorization' }));
    fireEvent.change(await screen.findByLabelText('Auth Type'), { target: { value: 'bearer' } });
    fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'mine' } });
    await waitFor(() => {
      expect(rig.stored.get('r1')).toEqual({ type: 'bearer', fields: { token: 'mine' } });
    });
    fireEvent.click(screen.getByRole('tab', { name: /^Headers/ }));
    fireEvent.click(screen.getByLabelText('Hidden headers'));
    expect(await screen.findByText('Bearer mine')).toBeTruthy();
  });

  it('Given a request that is not saved, then its choice is held in the draft and shown in the hidden headers', async () => {
    const rig = fake(undefined);
    render(<Editor api={rig.api} target={{ workspaceId: 'w1' }} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Authorization' }));
    fireEvent.change(await screen.findByLabelText('Auth Type'), { target: { value: 'bearer' } });
    fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'draft' } });
    expect(rig.sets).toHaveLength(0);
    fireEvent.click(screen.getByRole('tab', { name: /^Headers/ }));
    fireEvent.click(screen.getByLabelText('Hidden headers'));
    expect(await screen.findByText('Bearer draft')).toBeTruthy();
  });

  it('Given a window without authorization, then the request has no Authorization tab', () => {
    render(
      <>
        <RequestEditor
          request={createRequest('http')}
          customMethods={[]}
          onChange={() => undefined}
          onRememberMethod={() => undefined}
        />
      </>,
    );
    expect(screen.queryByRole('tab', { name: 'Authorization' })).toBeNull();
  });
});

describe('the authorization API of the window', () => {
  it('Given the channels, then each call sends the right request and returns the reply', async () => {
    const calls: { channel: string; request: unknown }[] = [];
    const config = { type: 'bearer', fields: { token: 't' } };
    const invoke = ((channel: string, request: unknown) => {
      calls.push({ channel, request });
      const value: Record<string, unknown> = {
        'auth.types': { types: [] },
        'auth.get': { config },
        'auth.set': { ok: true, config },
        'auth.effective': { source: 'none', headers: [] },
        'auth.chooseKeyFile': { text: 'KEY' },
      };
      return Promise.resolve({ ok: true, value: value[channel] });
    }) as unknown as Invoke;
    const api = createAuthApi(invoke);
    expect(await api.types()).toEqual([]);
    expect(await api.get('r1')).toEqual(config);
    expect(await api.set('r1', 'w1', config)).toEqual({ ok: true, config });
    expect(await api.effective(config, undefined)).toEqual({ source: 'none', headers: [] });
    await api.effective(config, 'r1');
    expect(await api.chooseKeyFile()).toBe('KEY');
    expect(calls.map((call) => call.channel)).toEqual([
      'auth.types',
      'auth.get',
      'auth.set',
      'auth.effective',
      'auth.effective',
      'auth.chooseKeyFile',
    ]);
    expect(calls[3]?.request).toEqual({ own: config });
    expect(calls[4]?.request).toEqual({ own: config, elementId: 'r1' });
  });
});

describe('Edit in parent', () => {
  it('Given a parent is opened, then its page starts on the Authorization tab until something else is selected', () => {
    const select = vi.fn(() => Promise.resolve());
    const initial: { selected: string | undefined } = { selected: 'r1' };
    const { result, rerender } = renderHook(({ selected }) => useParentFocus(selected, select), {
      initialProps: initial,
    });
    expect(result.current.focus).toBeUndefined();
    act(() => {
      result.current.open('c1');
    });
    expect(select).toHaveBeenCalledWith('c1');
    expect(result.current.focus).toEqual({ id: 'c1', token: 1 });
    rerender({ selected: 'c1' });
    expect(result.current.focus).toEqual({ id: 'c1', token: 1 });
    rerender({ selected: 'other' });
    expect(result.current.focus).toBeUndefined();
    rerender({ selected: undefined });
    expect(result.current.focus).toBeUndefined();
    act(() => {
      result.current.open('c2');
    });
    expect(result.current.focus).toEqual({ id: 'c2', token: 2 });
  });

  it('Given the context, then a component outside the provider sees no authorization', () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current).toBeUndefined();
  });
});

describe('the authorization hooks', () => {
  it('Given no API, then there are no types, nothing is effective and a change stays local', () => {
    const types = renderHook(() => useAuthTypes(undefined));
    expect(types.result.current).toEqual([]);
    const effective = renderHook(() => useEffectiveAuth(undefined, INHERIT_VIEW, undefined));
    expect(effective.result.current).toBeUndefined();
    const stored = renderHook(() => useStoredAuth(undefined, 'r1', 'w1'));
    expect(stored.result.current.config).toBeUndefined();
    act(() => {
      stored.result.current.change(INHERIT_VIEW);
    });
    expect(stored.result.current.config).toEqual(INHERIT_VIEW);
  });

  it('Given an element but no workspace, then a change is kept locally and not sent', () => {
    const rig = fake(undefined);
    const stored = renderHook(() => useStoredAuth(rig.api, 'r1', undefined));
    act(() => {
      stored.result.current.change({ type: 'none', fields: {} });
    });
    expect(rig.sets).toHaveLength(0);
    expect(stored.result.current.config).toEqual({ type: 'none', fields: {} });
  });

  it('Given an answer that arrives after the configuration changed or the window closed, then it is ignored', async () => {
    const answers: ((view: { source: 'none'; headers: [] }) => void)[] = [];
    const api: AuthApi = {
      ...fake(undefined).api,
      effective: () =>
        new Promise((resolve) => {
          answers.push(resolve);
        }),
    };
    const { result, unmount } = renderHook(() => useEffectiveAuth(api, INHERIT_VIEW, 'r1'));
    unmount();
    await act(async () => {
      answers[0]?.({ source: 'none', headers: [] });
      await Promise.resolve();
    });
    expect(result.current).toBeUndefined();
  });
});
