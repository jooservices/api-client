// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCookiesApi, type CookieEntry, type CookiesApi, type CookieJarView } from './api.js';
import { CookiesManager } from './cookies-manager.js';

afterEach(cleanup);

const entry = (name: string, domain = 'a.test', path = '/'): CookieEntry => ({
  name,
  value: 'v',
  domain,
  path,
  expires: 'Session',
  httpOnly: false,
  secure: false,
  sameSite: '',
  raw: `${name}=v; Path=${path}`,
});

/** An in-memory jar behind the same calls as the real one. */
function fakeApi(start: CookieJarView = { domains: [], allowed: [] }): CookiesApi & {
  readonly saved: { domain: string; raw: string; previous?: { name: string; path: string } }[];
  readonly scopes: (string | undefined)[];
} {
  let jar = start;
  const saved: { domain: string; raw: string; previous?: { name: string; path: string } }[] = [];
  const scopes: (string | undefined)[] = [];
  return {
    saved,
    scopes,
    list: (workspaceId) => {
      scopes.push(workspaceId);
      return Promise.resolve(jar);
    },
    save: ({ domain, raw, previous }) => {
      saved.push({ domain, raw, ...(previous === undefined ? {} : { previous }) });
      if (raw.startsWith('=')) return Promise.resolve({ ok: false, problem: 'NO_NAME' });
      if (raw.includes('Domain=')) return Promise.resolve({ ok: false, problem: 'DOMAIN_MISMATCH' });
      if (raw.includes('Expires=')) return Promise.resolve({ ok: false, problem: 'ALREADY_EXPIRED' });
      if (domain.includes(' ')) return Promise.resolve({ ok: false, problem: 'DOMAIN_INVALID' });
      const name = raw.split('=')[0] ?? '';
      const cookie = { ...entry(name, domain), raw };
      const others = jar.domains.filter((candidate) => candidate.domain !== domain);
      const mine = (jar.domains.find((candidate) => candidate.domain === domain)?.cookies ?? []).filter(
        (candidate) => candidate.name !== previous?.name && candidate.name !== name,
      );
      jar = { ...jar, domains: [...others, { domain, cookies: [...mine, cookie] }] };
      return Promise.resolve({ ok: true, value: cookie });
    },
    remove: (_workspaceId, domain, key) => {
      jar = {
        ...jar,
        domains: jar.domains.map((candidate) =>
          candidate.domain === domain
            ? { ...candidate, cookies: candidate.cookies.filter((cookie) => cookie.name !== key.name) }
            : candidate,
        ),
      };
      return Promise.resolve(true);
    },
    removeDomain: (_workspaceId, domain) => {
      jar = { ...jar, domains: jar.domains.filter((candidate) => candidate.domain !== domain) };
      return Promise.resolve(1);
    },
    allow: (domain, allowed) => {
      if (domain.includes(' ') || domain === '') return Promise.resolve({ ok: false, problem: 'DOMAIN_INVALID' });
      const next = allowed ? [...jar.allowed, domain] : jar.allowed.filter((name) => name !== domain);
      jar = { ...jar, allowed: next };
      return Promise.resolve({ ok: true, value: next });
    },
  };
}

const first = (items: readonly HTMLElement[]): HTMLElement => {
  const [one] = items;
  if (one === undefined) throw new Error('Nothing was found.');
  return one;
};

const open = async (api: CookiesApi, workspaceId?: string): Promise<void> => {
  render(<CookiesManager api={api} workspaceId={workspaceId} onClose={vi.fn()} />);
  await screen.findByRole('dialog', { name: 'Manage Cookies' });
};

const JAR: CookieJarView = {
  domains: [
    { domain: 'a.test', cookies: [entry('sid'), entry('theme')] },
    { domain: 'b.test', cookies: [entry('token')] },
  ],
  allowed: ['a.test'],
};

describe('Manage Cookies', () => {
  it('Given a jar with two domains, when the manager opens, then the domains are listed with their counts and every cookie is a chip', async () => {
    const api = fakeApi(JAR);
    await open(api, 'ws-1');
    expect(await screen.findByRole('heading', { name: 'a.test (2)' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'b.test (1)' })).toBeTruthy();
    const chips = within(screen.getByRole('list', { name: 'a.test' })).getAllByRole('button');
    expect(chips.map((chip) => chip.textContent)).toEqual(['sid', 'theme']);
    expect(api.scopes).toEqual(['ws-1']);
  });

  it('Given an empty jar, when the manager opens, then it says so', async () => {
    await open(fakeApi());
    expect(await screen.findByText(/No cookies yet/)).toBeTruthy();
  });

  it('Given a domain that is added, when a cookie is added to it as raw text, then the domain lists the new chip and the editor closes', async () => {
    const api = fakeApi();
    await open(api);
    fireEvent.change(screen.getByLabelText('Domain'), { target: { value: ' Example.com ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add domain' }));
    expect(screen.getByRole('heading', { name: 'example.com (0)' })).toBeTruthy();
    expect(screen.getByText('No cookies for this domain yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '+ Add Cookie' }));
    fireEvent.change(screen.getByLabelText(/^Cookie \(/), { target: { value: 'token=1; Path=/; Secure' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save cookie' }));
    expect(await screen.findByRole('heading', { name: 'example.com (1)' })).toBeTruthy();
    expect(api.saved).toEqual([{ domain: 'example.com', raw: 'token=1; Path=/; Secure' }]);
    expect(screen.queryByLabelText(/^Cookie \(/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit cookie token' })).toBeTruthy();
  });

  it('Given a blank domain, when it is added, then nothing is listed; a domain that is added twice is listed once', async () => {
    await open(fakeApi());
    fireEvent.click(screen.getByRole('button', { name: 'Add domain' }));
    expect(screen.queryByRole('heading', { level: 4 })).toBeNull();
    for (const domain of ['a.test', 'a.test']) {
      fireEvent.change(screen.getByLabelText('Domain'), { target: { value: domain } });
      fireEvent.click(screen.getByRole('button', { name: 'Add domain' }));
    }
    expect(screen.getAllByRole('heading', { name: 'a.test (0)' })).toHaveLength(1);
  });

  it('Given a cookie, when its chip is clicked, then the raw form opens for editing, and saving it replaces the cookie', async () => {
    const api = fakeApi(JAR);
    await open(api);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit cookie sid' }));
    const text = screen.getByLabelText<HTMLTextAreaElement>(/^Cookie \(/);
    expect(text.value).toBe('sid=v; Path=/');
    fireEvent.change(text, { target: { value: 'sid=2; Path=/api; HttpOnly' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save cookie' }));
    await waitFor(() => {
      expect(api.saved.at(-1)).toEqual({
        domain: 'a.test',
        raw: 'sid=2; Path=/api; HttpOnly',
        previous: { name: 'sid', path: '/' },
      });
    });
    expect(await screen.findByRole('button', { name: 'Edit cookie sid' })).toBeTruthy();
  });

  it('Given text that is not a cookie, when it is saved, then the problem is shown and the editor stays open; cancel closes it', async () => {
    await open(fakeApi(JAR));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit cookie sid' }));
    for (const [raw, message] of [
      ['=x', 'The cookie needs a name: name=value.'],
      ['a=b; Domain=b.test', 'The Domain of the cookie must be the domain it is listed under.'],
      ['a=b; Expires=Wed, 09 Jun 2021 10:18:14 GMT', 'The cookie has already expired.'],
    ] as const) {
      fireEvent.change(screen.getByLabelText(/^Cookie \(/), { target: { value: raw } });
      fireEvent.click(screen.getByRole('button', { name: 'Save cookie' }));
      expect((await screen.findByRole('alert')).textContent).toBe(message);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText(/^Cookie \(/)).toBeNull();
  });

  it('Given a domain with spaces, when a cookie is saved under it, then the domain problem is shown', async () => {
    await open(fakeApi());
    fireEvent.change(screen.getByLabelText('Domain'), { target: { value: 'a b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add domain' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Add Cookie' }));
    fireEvent.change(screen.getByLabelText(/^Cookie \(/), { target: { value: 'a=b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save cookie' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The domain is not a valid host name.');
  });

  it('Given a cookie being edited, when Delete cookie is used, then it goes; a new cookie has no delete button', async () => {
    const api = fakeApi(JAR);
    await open(api);
    fireEvent.click(first(await screen.findAllByRole('button', { name: '+ Add Cookie' })));
    expect(screen.queryByRole('button', { name: 'Delete cookie' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Edit cookie theme' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete cookie' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Edit cookie theme' })).toBeNull();
    });
    expect(screen.getByRole('heading', { name: 'a.test (1)' })).toBeTruthy();
  });

  it('Given a domain, when "delete all" is used, then the domain and its cookies go, including a domain that was only added', async () => {
    await open(fakeApi(JAR));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete all for b.test' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'b.test (1)' })).toBeNull();
    });
    fireEvent.change(screen.getByLabelText('Domain'), { target: { value: 'c.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add domain' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete all for c.test' }));
    expect(screen.queryByRole('heading', { name: 'c.test (0)' })).toBeNull();
  });

  it('Given the allowlist, when a domain is allowed and removed, then the list follows and a bad domain shows its problem', async () => {
    await open(fakeApi(JAR));
    const allowlist = within(await screen.findByRole('region', { name: 'Domain allowlist' }));
    expect(allowlist.getByText('a.test')).toBeTruthy();
    fireEvent.change(allowlist.getByLabelText('Allowed domain'), { target: { value: 'example.com' } });
    fireEvent.click(allowlist.getByRole('button', { name: 'Allow domain' }));
    expect(await allowlist.findByText('example.com')).toBeTruthy();
    fireEvent.click(allowlist.getByRole('button', { name: 'Allow domain' }));
    expect((await allowlist.findByRole('alert')).textContent).toBe('The domain is not a valid host name.');
    fireEvent.change(allowlist.getByLabelText('Allowed domain'), { target: { value: 'ok.test' } });
    fireEvent.click(allowlist.getByRole('button', { name: 'Allow domain' }));
    await waitFor(() => {
      expect(allowlist.queryByRole('alert')).toBeNull();
    });
    fireEvent.click(allowlist.getByRole('button', { name: 'Remove a.test from the allowlist' }));
    await waitFor(() => {
      expect(allowlist.queryByText('a.test')).toBeNull();
    });
  });

  it('Given an empty allowlist, when the manager opens, then it says no domain is allowed', async () => {
    await open(fakeApi());
    expect(await screen.findByText('No domain is allowed yet.')).toBeTruthy();
  });

  it('Given Escape or Close, when pressed, then the manager asks to close', async () => {
    const onClose = vi.fn();
    render(<CookiesManager api={fakeApi()} workspaceId={undefined} onClose={onClose} />);
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('cookies api', () => {
  it('Given the channels, when the api is used, then each call goes through its channel with the workspace and answers in plain values', async () => {
    const calls: [string, unknown][] = [];
    const cookie = entry('sid');
    const invoke: Invoke = (channel, request) => {
      calls.push([channel, request]);
      const value =
        channel === 'cookies.list'
          ? { domains: [{ domain: 'a.test', cookies: [cookie] }], allowed: ['a.test'] }
          : channel === 'cookies.save'
            ? { ok: true, cookie }
            : channel === 'cookies.delete'
              ? { removed: true }
              : channel === 'cookies.deleteDomain'
                ? { removed: 3 }
                : { ok: false, problem: 'DOMAIN_INVALID' };
      return Promise.resolve({ ok: true, value });
    };
    const api = createCookiesApi(invoke);
    expect((await api.list('ws-1')).allowed).toEqual(['a.test']);
    expect(await api.list(undefined)).toMatchObject({ domains: [{ domain: 'a.test' }] });
    expect(await api.save({ workspaceId: 'ws-1', domain: 'a.test', raw: 'sid=v' })).toEqual({
      ok: true,
      value: cookie,
    });
    await api.save({ workspaceId: undefined, domain: 'a.test', raw: 'sid=v', previous: { name: 'sid', path: '/' } });
    expect(await api.remove('ws-1', 'a.test', { name: 'sid', path: '/' })).toBe(true);
    expect(await api.removeDomain('ws-1', 'a.test')).toBe(3);
    expect(await api.allow('bad domain', true)).toEqual({ ok: false, problem: 'DOMAIN_INVALID' });
    expect(calls.map(([channel]) => channel)).toEqual([
      'cookies.list',
      'cookies.list',
      'cookies.save',
      'cookies.save',
      'cookies.delete',
      'cookies.deleteDomain',
      'cookies.allow',
    ]);
    expect(calls[0]?.[1]).toEqual({ workspaceId: 'ws-1' });
    expect(calls[1]?.[1]).toEqual({});
    expect(calls[3]?.[1]).toEqual({ domain: 'a.test', raw: 'sid=v', previous: { name: 'sid', path: '/' } });
  });

  it('Given a save that the main process refuses, when it answers, then the problem comes back as it is', async () => {
    const invoke: Invoke = () => Promise.resolve({ ok: true, value: { ok: false, problem: 'NO_NAME' } });
    expect(await createCookiesApi(invoke).save({ workspaceId: undefined, domain: 'a.test', raw: '=x' })).toEqual({
      ok: false,
      problem: 'NO_NAME',
    });
  });

  it('Given an allow call that works, when it answers, then the allowlist comes back as the value', async () => {
    const invoke: Invoke = () => Promise.resolve({ ok: true, value: { ok: true, allowed: ['a.test'] } });
    expect(await createCookiesApi(invoke).allow('a.test', true)).toEqual({ ok: true, value: ['a.test'] });
  });
});
