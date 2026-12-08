// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExecutionResultMessage, SendInputMessage } from '../../shared/execution-channels.js';
import type { ExecutionApi } from '../features/request/execution-api.js';
import {
  createVariablesApi,
  type CreateOutcome,
  type Overview,
  type ScopeChoice,
  type Scopes,
  type VariablesApi,
  type Where,
} from '../features/variables/api.js';
import { sourceOf } from '../features/variables/scope.js';
import { useCreateVariable } from '../features/variables/create-variable.js';
import { variableTexts } from '../features/variables/texts.js';
import { MainWindow } from './main-window.js';
import { useExecutions } from './use-executions.js';
import { fieldValue, rightClick, selectInField, setField } from '../test-support/fields.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

interface FakeVariables extends VariablesApi {
  readonly checks: { where: Where; texts: readonly string[] }[];
  readonly created: { where: Where; scope: ScopeChoice; name: string; value: string }[];
  undefinedNow: readonly string[];
  scopesNow: Scopes;
  outcome: CreateOutcome;
  overviewNow: Overview;
  readonly values: { where: Where; name: string; value: string }[];
  valueOutcome: boolean;
}

function fakeVariables(): FakeVariables {
  const f: FakeVariables = {
    checks: [],
    created: [],
    undefinedNow: [],
    scopesNow: { global: true, collection: true },
    outcome: { ok: true },
    overviewNow: { effective: [], scopes: [], dynamic: [] },
    values: [],
    valueOutcome: true,
    overview: () => Promise.resolve(f.overviewNow),
    setValue: (where, name, value) => {
      f.values.push({ where, name, value });
      return Promise.resolve(f.valueOutcome);
    },
    undefinedIn: (where, texts) => {
      f.checks.push({ where, texts });
      return Promise.resolve(f.undefinedNow);
    },
    scopes: () => Promise.resolve(f.scopesNow),
    create: (where, scope, name, value) => {
      f.created.push({ where, scope, name, value });
      if (f.outcome.ok) f.undefinedNow = f.undefinedNow.filter((n) => n !== name);
      return Promise.resolve(f.outcome);
    },
  };
  return f;
}

const url = (value: string): void => {
  setField(screen.getByRole('textbox', { name: 'Request URL' }), value);
};

const response = {
  statusCode: 200,
  statusMessage: 'OK',
  httpVersion: '1.1',
  headers: [{ name: 'Content-Type', value: 'text/plain' }],
  sizeBytes: 11,
  totalMs: 1,
  bodyFile: '/tmp/x',
  timings: {},
};

function execution(body: string): { api: ExecutionApi; sent: SendInputMessage[] } {
  const sent: SendInputMessage[] = [];
  return {
    sent,
    api: {
      send: (input) => {
        sent.push(input);
        const done: ExecutionResultMessage = { requestId: input.requestId, outcome: 'completed', response };
        return Promise.resolve(done);
      },
      cancel: () => Promise.resolve(true),
      saveBody: () => Promise.resolve(true),
      chooseFiles: () => Promise.resolve([]),
      embedFiles: () => Promise.resolve([]),
      readBody: () => Promise.resolve({ status: 'ok', bytes: new TextEncoder().encode(body) }),
      onProgress: () => () => undefined,
    },
  };
}

describe('the variables api', () => {
  it('Given the three calls, when made with and without a workspace and an element, then each sends only what is given', async () => {
    const calls: { channel: string; request: unknown }[] = [];
    const invoke: Invoke = (channel, request) => {
      calls.push({ channel, request });
      if (channel === 'variables.check') return Promise.resolve({ ok: true, value: { undefinedNames: ['a'] } });
      if (channel === 'variables.scopes')
        return Promise.resolve({ ok: true, value: { global: true, collection: false } });
      const variable = {
        name: 'n',
        initialValue: 'v',
        currentValue: 'v',
        enabled: true,
        description: '',
        type: 'default',
      };
      return Promise.resolve({
        ok: true,
        value:
          request && (request as { name: string }).name === 'bad'
            ? { ok: false, problem: 'NAME_INVALID' }
            : { ok: true, variable },
      });
    };
    const api = createVariablesApi(invoke);
    expect(await api.undefinedIn({ workspaceId: 'w', elementId: 'e', environmentId: 'env' }, ['{{a}}'])).toEqual(['a']);
    expect(await api.scopes({})).toEqual({ global: true, collection: false });
    expect(await api.create({ workspaceId: 'w' }, 'global', 'n', 'v')).toEqual({ ok: true });
    expect(await api.create({ elementId: 'e' }, 'collection', 'bad', 'v')).toEqual({
      ok: false,
      problem: 'NAME_INVALID',
    });
    expect(calls.map((c) => c.request)).toEqual([
      { workspaceId: 'w', elementId: 'e', environmentId: 'env', texts: ['{{a}}'] },
      {},
      { workspaceId: 'w', scope: 'global', name: 'n', value: 'v' },
      { elementId: 'e', scope: 'collection', name: 'bad', value: 'v' },
    ]);
  });

  it('Given a check that cannot be answered, when the undefined names are asked, then nothing is flagged', async () => {
    const api = createVariablesApi((() => Promise.resolve(undefined)) as unknown as Invoke);
    expect(await api.undefinedIn({}, ['{{a}}'])).toEqual([]);
  });
});

describe('the strings of a request', () => {
  it('Given a request with enabled and disabled rows, when its texts are listed, then only what is sent is included', async () => {
    const { newHttpRequest } = await import('@api-client/requests');
    const base = newHttpRequest();
    const row = (key: string, value: string, enabled: boolean) => ({ enabled, key, value, description: '' });
    const texts = variableTexts({
      ...base,
      url: 'https://{{host}}/x',
      params: [row('a', '{{p}}', true), row('off', '{{no}}', false)],
      headers: [row('X-{{h}}', 'v', true)],
      pathVariables: [{ key: 'id', value: '{{id}}', description: '' }],
    });
    expect(texts).toEqual(['https://{{host}}/x', 'a', '{{p}}', 'X-{{h}}', 'v', '{{id}}', JSON.stringify(base.body)]);
  });
});

describe('executions of saved requests', () => {
  it('Given a tab that is a saved request, when it is sent, then the element is part of the message; an unsaved tab sends none', async () => {
    const { newHttpRequest } = await import('@api-client/requests');
    const sent: SendInputMessage[] = [];
    const api: ExecutionApi = {
      send: (input) => {
        sent.push(input);
        return Promise.resolve({ requestId: input.requestId, outcome: 'cancelled' });
      },
      cancel: () => Promise.resolve(true),
      saveBody: () => Promise.resolve(true),
      chooseFiles: () => Promise.resolve([]),
      embedFiles: () => Promise.resolve([]),
      readBody: () => Promise.resolve({ status: 'missing' }),
      onProgress: () => () => undefined,
    };
    let environment: string | undefined = 'env1';
    const { result } = renderHook(() =>
      useExecutions(
        api,
        'w1',
        (tab) => (tab === 'saved' ? 'el1' : undefined),
        () => environment,
      ),
    );
    act(() => {
      result.current.send('saved', newHttpRequest(), false);
    });
    environment = undefined;
    act(() => {
      result.current.send('draft', newHttpRequest(), false);
    });
    expect(sent[0]).toMatchObject({ workspaceId: 'w1', elementId: 'el1', environmentId: 'env1' });
    expect(sent[1]).not.toHaveProperty('elementId');
    expect(sent[1]).not.toHaveProperty('environmentId');
  });
});

describe('undefined variables in the window', () => {
  it('Given a URL with a name that has no value, when the request is typed, then it is flagged and a variable can be created for it in a chosen scope', async () => {
    const variables = fakeVariables();
    variables.undefinedNow = ['newName'];
    render(<MainWindow banner={null} variables={variables} workspaceId="w1" />);
    url('https://{{newName}}/x');
    const notice = await screen.findByRole('status', { name: 'Variable warnings' });
    expect(within(notice).getByText('{{newName}} has no value and is sent as written.')).toBeTruthy();
    expect(variables.checks.at(-1)?.where).toEqual({ workspaceId: 'w1', elementId: undefined });
    expect(variables.checks.at(-1)?.texts[0]).toBe('https://{{newName}}/x');
    fireEvent.click(screen.getByRole('button', { name: 'Create variable newName' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create variable' });
    expect(within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('newName');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Value' }), { target: { value: 'v1' } });
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Scope' }), { target: { value: 'global' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(variables.created).toEqual([
      { where: { workspaceId: 'w1', elementId: undefined }, scope: 'global', name: 'newName', value: 'v1' },
    ]);
    await waitFor(() => {
      expect(screen.queryByRole('status', { name: 'Variable warnings' })).toBeNull();
    });
  });

  it('Given undefined and empty variables in the URL, when it is typed, then both are listed with a text warning and each can be removed from the URL', async () => {
    const variables = fakeVariables();
    variables.undefinedNow = ['nope'];
    variables.overviewNow = {
      effective: [{ name: 'blank', scope: 'global', state: 'empty', value: '', secret: false }],
      scopes: [],
      dynamic: [],
    };
    render(<MainWindow banner={null} variables={variables} workspaceId="w1" />);
    url('https://{{nope}}/{{blank}}/{{nope}}');
    const notice = await screen.findByRole('status', { name: 'Variable warnings' });
    await waitFor(() => {
      expect(within(notice).getAllByText('⚠ Warning:')).toHaveLength(2);
    });
    expect(within(notice).getByText('{{nope}} has no value and is sent as written.')).toBeTruthy();
    expect(within(notice).getByText('{{blank}} is empty and is sent empty.')).toBeTruthy();
    expect(within(notice).queryByRole('button', { name: 'Create variable blank' })).toBeNull();
    fireEvent.click(within(notice).getByRole('button', { name: 'Remove from URL: {{nope}}' }));
    await waitFor(() => {
      expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('https:///{{blank}}/');
    });
    fireEvent.click(within(notice).getByRole('button', { name: 'Remove from URL: {{blank}}' }));
    await waitFor(() => {
      expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('https:////');
    });
  });

  it('Given an undefined name that is only in the body, when it is typed, then Remove from URL is not offered', async () => {
    const variables = fakeVariables();
    variables.undefinedNow = ['inBody'];
    render(<MainWindow banner={null} variables={variables} workspaceId="w1" />);
    url('https://x.test');
    const notice = await screen.findByRole('status', { name: 'Variable warnings' });
    expect(within(notice).getByRole('button', { name: 'Create variable inBody' })).toBeTruthy();
    expect(within(notice).queryByRole('button', { name: /Remove/ })).toBeNull();
  });

  it('Given a request with no undefined variable, when it is typed, then nothing is flagged', async () => {
    const variables = fakeVariables();
    render(<MainWindow banner={null} variables={variables} />);
    url('https://x.test');
    await waitFor(() => {
      expect(variables.checks.length).toBeGreaterThan(0);
    });
    expect(screen.queryByRole('status', { name: 'Variable warnings' })).toBeNull();
  });

  it('Given a request that changes before the check answers, when the old answer arrives, then it is ignored', async () => {
    const variables = fakeVariables();
    let release: (names: readonly string[]) => void = () => undefined;
    variables.undefinedIn = () => new Promise((resolve) => (release = resolve));
    const { unmount } = render(<MainWindow banner={null} variables={variables} />);
    url('https://{{old}}');
    await waitFor(() => {
      expect(release).not.toBe(undefined);
    });
    await new Promise((resolve) => setTimeout(resolve, 350));
    unmount();
    release(['old']);
    expect(screen.queryByRole('status', { name: 'Variable warnings' })).toBeNull();
  });
});

/** Selects text in the window once the Set as variable button exists, and waits until it is enabled. */
async function selectText(text: string): Promise<void> {
  await screen.findByRole('button', { name: 'Set as variable' });
  await act(() => Promise.resolve());
  vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => text } as Selection);
  act(() => {
    document.dispatchEvent(new Event('selectionchange'));
  });
  await waitFor(() => {
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Set as variable' }).disabled).toBe(false);
  });
}

describe('create variable dialog', () => {
  async function openDialog(variables: FakeVariables, text = 'abc'): Promise<HTMLElement> {
    render(<MainWindow banner={null} execution={execution(text).api} variables={variables} />);
    url('http://h.test/');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByRole('tablist', { name: 'Response parts' });
    return document.body;
  }

  it('Given text selected in a response, when Set as variable is chosen, then a variable with that value is created in the chosen scope', async () => {
    const variables = fakeVariables();
    await openDialog(variables, 'hello world');
    const button = await screen.findByRole<HTMLButtonElement>('button', { name: 'Set as variable' });
    expect(button.disabled).toBe(true);
    await act(() => Promise.resolve());
    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => 'world' } as Selection);
    act(() => {
      document.dispatchEvent(new Event('selectionchange'));
    });
    await waitFor(() => {
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Set as variable' }).disabled).toBe(false);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Set as variable' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create variable' });
    expect(within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Value' }).value).toBe('world');
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name' }), { target: { value: ' word ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(variables.created).toEqual([
        { where: { workspaceId: undefined, elementId: undefined }, scope: 'collection', name: 'word', value: 'world' },
      ]);
    });
  });

  it('Given a refused name, when Create is chosen, then the reason is shown and the dialog stays; unknown reasons are shown as they are', async () => {
    const variables = fakeVariables();
    variables.outcome = { ok: false, problem: 'NAME_TAKEN' };
    await openDialog(variables, 'text');
    await selectText('x');
    fireEvent.click(screen.getByRole('button', { name: 'Set as variable' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create variable' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'A variable with this name already exists in that scope.',
    );
    variables.outcome = { ok: false, problem: 'SOMETHING_ELSE' };
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(within(dialog).getByRole('alert').textContent).toBe('SOMETHING_ELSE');
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Given only the global scope, when the dialog opens, then Global is chosen; given no scope, Create is disabled', async () => {
    const variables = fakeVariables();
    variables.scopesNow = { global: true, collection: false };
    await openDialog(variables, 'text');
    await selectText('x');
    fireEvent.click(screen.getByRole('button', { name: 'Set as variable' }));
    let dialog = await screen.findByRole('dialog', { name: 'Create variable' });
    expect(within(dialog).getByRole<HTMLSelectElement>('combobox', { name: 'Scope' }).value).toBe('global');
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Scope' }), { target: { value: 'collection' } });
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Scope' }), { target: { value: 'global' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    variables.scopesNow = { global: false, collection: false };
    fireEvent.click(screen.getByRole('button', { name: 'Set as variable' }));
    dialog = await screen.findByRole('dialog', { name: 'Create variable' });
    expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Create' }).disabled).toBe(true);
  });

  it('Given no variables api, when a response is shown, then Set as variable is not offered', async () => {
    render(<MainWindow banner={null} execution={execution('abc').api} />);
    url('http://h.test/');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByRole('tablist', { name: 'Response parts' });
    expect(screen.queryByRole('button', { name: 'Set as variable' })).toBeNull();
  });

  it('Given a selection that is not available, when the selection changes, then the button stays disabled', async () => {
    await openDialog(fakeVariables(), 'abc');
    await screen.findByRole('button', { name: 'Set as variable' });
    await act(() => Promise.resolve());
    vi.spyOn(window, 'getSelection').mockReturnValue(null);
    act(() => {
      document.dispatchEvent(new Event('selectionchange'));
    });
    expect(await screen.findByRole<HTMLButtonElement>('button', { name: 'Set as variable' })).toHaveProperty(
      'disabled',
      true,
    );
  });
});

describe('useCreateVariable', () => {
  it('Given no api, when it is opened, then nothing is shown', () => {
    const { result } = renderHook(() => useCreateVariable(undefined, {}));
    act(() => {
      result.current.open();
    });
    expect(result.current.dialog).toBeNull();
    expect(result.current.created).toBe(0);
  });
});

const overview = (): Overview => ({
  effective: [
    { name: 'host', scope: 'environment', state: 'resolved', value: 'api.test', secret: false },
    { name: 'token', scope: 'global', state: 'resolved', value: '', secret: true },
    { name: 'empty', scope: 'collection', state: 'empty', value: '', secret: false },
  ],
  scopes: [
    {
      scope: 'environment',
      variables: [{ name: 'host', initialValue: 'a', currentValue: 'api.test', enabled: true, type: 'default' }],
    },
    {
      scope: 'global',
      variables: [
        { name: 'token', initialValue: '', currentValue: '', enabled: true, type: 'secret' },
        { name: 'blank', initialValue: '', currentValue: '', enabled: true, type: 'default' },
      ],
    },
    { scope: 'custom', variables: [] },
  ],
  dynamic: [{ name: '$guid', description: 'A new UUID' }],
});

describe('the variables api: overview and values', () => {
  it('Given the overview and the value change, when called, then each sends the place and answers', async () => {
    const calls: { channel: string; request: unknown }[] = [];
    const invoke: Invoke = (channel, request) => {
      calls.push({ channel, request });
      return Promise.resolve({
        ok: true,
        value: channel === 'variables.overview' ? { effective: [], scopes: [], dynamic: [] } : { ok: true },
      });
    };
    const api = createVariablesApi(invoke);
    expect(await api.overview({ workspaceId: 'w' })).toEqual({ effective: [], scopes: [], dynamic: [] });
    expect(await api.setValue({ elementId: 'e', environmentId: 'env' }, 'host', 'x')).toBe(true);
    expect(calls.map((c) => c.request)).toEqual([
      { workspaceId: 'w' },
      { elementId: 'e', environmentId: 'env', name: 'host', value: 'x' },
    ]);
  });
});

describe('the variables of the request in the window', () => {
  const open = async (variables: FakeVariables): Promise<void> => {
    render(<MainWindow banner={null} variables={variables} workspaceId="w1" />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Variables' })).toBeTruthy();
    });
  };

  it('Given names of the request, when the sidebar opens, then each shows its scope and an editable current value that is saved', async () => {
    const variables = fakeVariables();
    variables.overviewNow = overview();
    await open(variables);
    url('https://{{host}}/{{token}}/{{nowhere}}/{{$guid}}/{{empty}}');
    expect(screen.queryByRole('complementary', { name: 'Variables' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Variables' }));
    const panel = await screen.findByRole('complementary', { name: 'Variables' });
    await waitFor(() => {
      expect(within(panel).getByLabelText('Current value of host')).toBeTruthy();
    });
    expect(within(panel).getByText('Environment')).toBeTruthy();
    expect(within(panel).getByText('(secret)')).toBeTruthy();
    expect(within(panel).getByText('No value')).toBeTruthy();
    expect(within(panel).getByText('Generated when sent')).toBeTruthy();
    const save = within(panel).getByRole<HTMLButtonElement>('button', { name: 'Save host' });
    expect(save.disabled).toBe(true);
    fireEvent.change(within(panel).getByLabelText('Current value of host'), { target: { value: 'b.test' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Save host' }));
    await waitFor(() => {
      expect(variables.values).toEqual([
        { where: { workspaceId: 'w1', elementId: undefined }, name: 'host', value: 'b.test' },
      ]);
    });
    await waitFor(() => {
      expect(within(panel).getByRole<HTMLButtonElement>('button', { name: 'Save host' }).disabled).toBe(true);
    });
  });

  it('Given a value that cannot be saved, when Save is chosen, then the edit stays', async () => {
    const variables = fakeVariables();
    variables.overviewNow = overview();
    variables.valueOutcome = false;
    await open(variables);
    url('{{host}}');
    fireEvent.click(screen.getByRole('button', { name: 'Variables' }));
    const field = await screen.findByLabelText('Current value of host');
    fireEvent.change(field, { target: { value: 'z' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save host' }));
    await waitFor(() => {
      expect(variables.values.length).toBe(1);
    });
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Current value of host' }).value).toBe('z');
  });

  it('Given the All variables view, when chosen, then every variable shows by scope; with none a note says so', async () => {
    const variables = fakeVariables();
    variables.overviewNow = overview();
    await open(variables);
    fireEvent.click(screen.getByRole('button', { name: 'Variables' }));
    expect(await screen.findByText('This request uses no variables.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'All variables' }));
    const environment = await screen.findByRole('region', { name: 'Environment variables' });
    expect(within(environment).getByText('api.test')).toBeTruthy();
    const global = screen.getByRole('region', { name: 'Global variables' });
    expect(within(global).getByText('(secret)')).toBeTruthy();
    expect(within(global).getByText('(empty)')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'custom variables' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Variables in request' }));
    expect(screen.getByText('This request uses no variables.')).toBeTruthy();
  });

  it('Given no variable at all, when All variables is chosen, then it says there are none yet', async () => {
    await open(fakeVariables());
    fireEvent.click(screen.getByRole('button', { name: 'Variables' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'All variables' }));
    expect(screen.getByText('No variables yet.')).toBeTruthy();
  });

  it('Given an overview that cannot be loaded, when the window opens, then the fields still work and the sidebar has no values', async () => {
    const variables = fakeVariables();
    variables.overview = () => Promise.reject(new Error('down'));
    render(<MainWindow banner={null} variables={variables} />);
    url('https://x.test/{{a}}');
    expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('https://x.test/{{a}}');
    fireEvent.click(screen.getByRole('button', { name: 'Variables' }));
    expect(await screen.findByText('No value')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'All variables' }));
    expect(screen.getByText('No variables yet.')).toBeTruthy();
  });
});

describe('an overview that arrives late', () => {
  it('Given a window that closes before the overview arrives, when it arrives, then it is dropped', async () => {
    const variables = fakeVariables();
    let arrive: (loaded: Overview) => void = () => undefined;
    variables.overview = () =>
      new Promise<Overview>((resolve) => {
        arrive = resolve;
      });
    const { unmount } = render(<MainWindow banner={null} variables={variables} />);
    unmount();
    await act(async () => {
      arrive(overview());
      await Promise.resolve();
    });
    expect(screen.queryByRole('textbox', { name: 'Request URL' })).toBeNull();
  });
});

describe('what the editors know of a request', () => {
  it('Given an overview, when a name is looked up, then dynamic names resolve, defined ones show their value and others are undefined', () => {
    const source = sourceOf(overview(), () => Promise.resolve(true));
    expect(source.lookup('$guid')).toMatchObject({ scope: 'dynamic', state: 'resolved' });
    expect(source.lookup('host')).toMatchObject({ scope: 'environment', value: 'api.test' });
    expect(source.lookup('nowhere')).toEqual({
      name: 'nowhere',
      scope: undefined,
      state: 'undefined',
      value: '',
      secret: false,
    });
    expect(source.suggestions().map((suggestion) => suggestion.name)).toEqual(['host', 'token', 'empty', '$guid']);
  });
});

describe('sending with empty variables', () => {
  const start = async (variables: FakeVariables): Promise<ReturnType<typeof execution>> => {
    const run = execution('ok');
    render(<MainWindow banner={null} execution={run.api} variables={variables} workspaceId="w1" />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Variables' })).toBeTruthy();
    });
    return run;
  };

  it('Given an empty variable, when Send is chosen, then the warning lists it; a value can be set and Send anyway sends', async () => {
    const variables = fakeVariables();
    variables.overviewNow = overview();
    const run = await start(variables);
    url('https://x.test/{{empty}}');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    const dialog = await screen.findByRole('dialog', { name: 'Some variables are empty' });
    expect(run.sent).toEqual([]);
    expect(within(dialog).getByText('{{empty}}')).toBeTruthy();
    const set = within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Set empty' });
    expect(set.disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText('Value of empty'), { target: { value: 'now' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Set empty' }));
    await waitFor(() => {
      expect(variables.values).toEqual([
        { where: { workspaceId: 'w1', elementId: undefined }, name: 'empty', value: 'now' },
      ]);
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send anyway' }));
    await waitFor(() => {
      expect(run.sent.length).toBe(1);
    });
    expect(screen.queryByRole('dialog', { name: 'Some variables are empty' })).toBeNull();
  });

  it('Given the warning, when Cancel is chosen, then nothing is sent; Send and Download also warns', async () => {
    const variables = fakeVariables();
    variables.overviewNow = overview();
    const run = await start(variables);
    url('{{empty}}');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Some variables are empty' })).toBeNull();
    expect(run.sent).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Send options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Send and Download' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Send anyway' }));
    await waitFor(() => {
      expect(run.sent.length).toBe(1);
    });
  });

  it('Given no empty variable, when Send is chosen, then it is sent at once', async () => {
    const variables = fakeVariables();
    variables.overviewNow = overview();
    const run = await start(variables);
    url('https://{{host}}/');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => {
      expect(run.sent.length).toBe(1);
    });
    expect(screen.queryByRole('dialog', { name: 'Some variables are empty' })).toBeNull();
  });
});

describe('Set as variable from a request field', () => {
  it('Given selected text in the URL, when the right-click menu is used, then the create dialog opens with the text as the value', async () => {
    const variables = fakeVariables();
    render(<MainWindow banner={null} variables={variables} workspaceId="w1" />);
    url('https://x.test/secret-part');
    const field = screen.getByRole('textbox', { name: 'Request URL' });
    selectInField(field, 15, 26);
    expect(rightClick(field)).toBe(false);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Set as variable' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create variable' });
    expect(within(dialog).getByRole<HTMLInputElement>('textbox', { name: 'Value' }).value).toBe('secret-part');
  });

  it('Given selected text in the key of a header, when the right-click menu is used, then Set as variable is offered', async () => {
    const variables = fakeVariables();
    render(<MainWindow banner={null} variables={variables} workspaceId="w1" />);
    fireEvent.click(screen.getByRole('tab', { name: /^Headers/ }));
    const key = screen.getByRole('textbox', { name: 'Key 1' });
    setField(key, 'X-Token');
    selectInField(key, 0, 7);
    rightClick(key);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Set as variable' }));
    expect(await screen.findByRole('dialog', { name: 'Create variable' })).toBeTruthy();
  });
});
