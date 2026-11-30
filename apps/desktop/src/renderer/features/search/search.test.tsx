// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  createSearchApi,
  type FindMatch,
  type FindPreview,
  type SearchAnswer,
  type SearchApi,
  type SearchHit,
} from './api.js';
import { emptyForm, groupByElement, selectionOf, specOf, toggled } from './find-model.js';
import { FindReplacePanel } from './find-replace-panel.js';
import { SearchBox } from './search-box.js';
import { commandText, fieldTitleKey, flattenHits, groupsOf, groupTitleKey } from './search-model.js';

afterEach(cleanup);

const hit = (id: string, kind: SearchHit['kind'], name: string, over: Partial<SearchHit> = {}): SearchHit => ({
  id,
  kind,
  name,
  path: ['Orders'],
  field: 'name',
  snippet: name,
  ...over,
});

const answer: SearchAnswer = {
  mode: 'search',
  groups: [
    { kind: 'collection', hits: [hit('c1', 'collection', 'Orders', { path: [] })] },
    {
      kind: 'request',
      hits: [
        hit('r1', 'request', 'List orders', { method: 'GET' }),
        hit('r2', 'request', 'Create order', { method: 'POST', field: 'url', snippet: 'https://x.test/orders' }),
      ],
    },
  ],
};

describe('the calls of the search', () => {
  it('Given the channels, when each call runs, then it sends the scope, the spec and the selection and answers an outcome', async () => {
    const sent: { channel: string; payload: unknown }[] = [];
    const answers: Record<string, unknown> = {
      'search.query': answer,
      'find.preview': { ok: true, value: { matches: [], total: 0, elements: 0, skipped: [] } },
      'find.replace': { ok: true, value: { replaced: 1, elements: 1, skipped: [], entryIds: ['e1'] } },
      'find.undo': { ok: false, code: 'NOT_FOUND', message: 'Nothing to undo.' },
    };
    const invoke: Invoke = (channel, payload) => {
      sent.push({ channel, payload });
      return Promise.resolve({ ok: true, value: answers[channel] });
    };
    const api = createSearchApi(invoke);
    const spec = specOf({ ...emptyForm, find: 'a' });
    expect(await api.query('w', 'a', { bodies: true, headers: false, scripts: false })).toEqual(answer);
    expect(await api.preview('w', spec, ['u'])).toMatchObject({ ok: true, value: { total: 0 } });
    expect(await api.replace('w', spec, [])).toMatchObject({ ok: true, value: { replaced: 1 } });
    expect(await api.replace('w', spec, [], [{ elementId: 'r', field: 'url' }])).toMatchObject({ ok: true });
    expect(await api.undo(['e1'])).toEqual({ ok: false, message: 'Nothing to undo.' });
    expect(sent.map((call) => call.channel)).toEqual([
      'search.query',
      'find.preview',
      'find.replace',
      'find.replace',
      'find.undo',
    ]);
    expect(sent[0]?.payload).toEqual({ workspaceId: 'w', text: 'a', bodies: true, headers: false, scripts: false });
    expect(sent[1]?.payload).toMatchObject({ unsaved: ['u'] });
    expect(sent[2]?.payload).not.toHaveProperty('selection');
    expect(sent[3]?.payload).toMatchObject({ selection: [{ elementId: 'r', field: 'url' }] });
  });
});

describe('the model of the search', () => {
  it('Given answers and hits, when read, then the groups, the order, the titles and the command text come out', () => {
    expect(commandText('  > save')).toBe(' save');
    expect(commandText('save')).toBeUndefined();
    expect(groupsOf(answer)).toHaveLength(2);
    expect(groupsOf({ mode: 'command', text: 'x' })).toEqual([]);
    expect(flattenHits(groupsOf(answer)).map((h) => h.id)).toEqual(['c1', 'r1', 'r2']);
    expect(['collection', 'folder', 'request'].map((kind) => groupTitleKey(kind as SearchHit['kind']))).toEqual([
      'search.group.collection',
      'search.group.folder',
      'search.group.request',
    ]);
    expect((['name', 'description', 'url', 'headers', 'body', 'scripts'] as const).map(fieldTitleKey)).toEqual([
      'search.field.name',
      'search.field.description',
      'search.field.url',
      'search.field.headers',
      'search.field.body',
      'search.field.scripts',
    ]);
  });
});

const match = (elementId: string, field: FindMatch['field'], over: Partial<FindMatch> = {}): FindMatch => ({
  elementId,
  name: `name-${elementId}`,
  kind: 'request',
  field,
  count: 1,
  before: 'staging',
  after: 'production',
  skipped: false,
  ...over,
});

describe('the model of find and replace', () => {
  it('Given a form, when turned into a spec, then the scope is left out when it is the whole workspace', () => {
    expect(specOf(emptyForm)).not.toHaveProperty('scopeId');
    expect(specOf({ ...emptyForm, scopeId: 'c1', fields: ['url'], kinds: ['request'] })).toMatchObject({
      scopeId: 'c1',
      fields: ['url'],
      kinds: ['request'],
    });
  });

  it('Given lists and matches, when toggled, grouped and selected, then each does what it says', () => {
    expect(toggled(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggled(['a', 'b'], 'a')).toEqual(['b']);
    const matches = [match('r1', 'url'), match('r1', 'headers'), match('r2', 'url')];
    const groups = groupByElement(matches);
    expect(groups.map((group) => [group.elementId, group.matches.length])).toEqual([
      ['r1', 2],
      ['r2', 1],
    ]);
    expect(selectionOf(matches, new Set(['r1:headers']))).toEqual([
      { elementId: 'r1', field: 'url' },
      { elementId: 'r2', field: 'url' },
    ]);
  });
});

type Fake = { readonly [K in keyof SearchApi]: Mock<SearchApi[K]> };

function fakeApi(): Fake {
  return {
    query: vi.fn<SearchApi['query']>(() => Promise.resolve(answer)),
    preview: vi.fn<SearchApi['preview']>(),
    replace: vi.fn<SearchApi['replace']>(),
    undo: vi.fn<SearchApi['undo']>(),
  };
}

const commands = [
  { id: 'saveRequest', title: 'Save', shortcut: 'Ctrl+S', run: vi.fn() },
  { id: 'console', title: 'Console', shortcut: undefined, run: vi.fn() },
];

describe('the search box', () => {
  function box(api = fakeApi()): {
    api: Fake;
    onOpen: ReturnType<typeof vi.fn>;
    onClose: ReturnType<typeof vi.fn>;
  } {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    render(<SearchBox api={api} workspaceId="w" commands={commands} onOpen={onOpen} onClose={onClose} />);
    return { api, onOpen, onClose };
  }
  const input = (): HTMLElement => screen.getByRole('searchbox', { name: 'Search elements' });

  it('Given a text, when typed, then the results come grouped by kind with the method, the path and where the text was found', async () => {
    const { api } = box();
    fireEvent.change(input(), { target: { value: 'order' } });
    const requests = await screen.findByRole('group', { name: 'Requests' });
    expect(within(requests).getByRole('option', { name: /GET List orders Orders/ })).toBeTruthy();
    expect(
      within(requests).getByRole('option', { name: /POST Create order.*URL: https:\/\/x.test\/orders/ }),
    ).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Collections' })).toBeTruthy();
    expect(api.query).toHaveBeenLastCalledWith('w', 'order', { bodies: false, headers: false, scripts: false });
  });

  it('Given the toggles, when bodies, headers and scripts are ticked, then the text is searched again with them', async () => {
    const { api } = box();
    fireEvent.change(input(), { target: { value: 'order' } });
    await screen.findByRole('group', { name: 'Requests' });
    for (const name of ['Bodies', 'Headers', 'Scripts']) fireEvent.click(screen.getByLabelText(name));
    await waitFor(() => {
      expect(api.query).toHaveBeenLastCalledWith('w', 'order', { bodies: true, headers: true, scripts: true });
    });
  });

  it('Given results, when the arrows move and Enter is pressed, then the selected one opens and the box closes; the arrows wrap', async () => {
    const { onOpen, onClose } = box();
    fireEvent.change(input(), { target: { value: 'order' } });
    await screen.findByRole('group', { name: 'Requests' });
    expect(screen.getAllByRole('option', { selected: true }).map((o) => o.textContent)).toEqual(['Orders']);
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'r2' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('Given a click on a result or Escape, then the result opens, or the box closes with nothing opened', async () => {
    const { onOpen, onClose } = box();
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: 'order' } });
    fireEvent.click(await screen.findByRole('option', { name: /GET List orders/ }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }));
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('Given a text that matches nothing, when typed, then the box says so; an empty text queries nothing', async () => {
    const api = fakeApi();
    api.query.mockResolvedValue({ mode: 'search', groups: [] });
    box(api);
    expect(api.query).not.toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: 'zzz' } });
    expect(await screen.findByText('Nothing found.')).toBeTruthy();
  });

  it('Given a greater-than sign, when typed, then the commands are listed with their shortcuts, filtered and run with Enter', () => {
    const { api, onClose } = box();
    fireEvent.change(input(), { target: { value: '>' } });
    const list = screen.getByRole('listbox', { name: 'Commands' });
    expect(within(list).getByRole('option', { name: /Save/ }).textContent).toContain('Ctrl+S');
    expect(within(list).getByRole('option', { name: /Console/ })).toBeTruthy();
    fireEvent.change(input(), { target: { value: '> sav' } });
    expect(screen.queryByRole('option', { name: /Console/ })).toBeNull();
    fireEvent.keyDown(input(), { key: 'ArrowDown' });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(commands[0]?.run).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.change(input(), { target: { value: '> nothing' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(screen.getByText('No command matches.')).toBeTruthy();
    expect(api.query).not.toHaveBeenCalled();
  });

  it('Given a command chosen with a click, when it runs, then the box closes first', () => {
    const { onClose } = box();
    fireEvent.change(input(), { target: { value: '>' } });
    fireEvent.click(screen.getByRole('option', { name: /Console/ }));
    expect(commands[1]?.run).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });
});

const preview = (matches: FindMatch[], skipped: FindPreview['skipped'] = []): FindPreview => ({
  matches,
  total: matches.length,
  elements: new Set(matches.map((m) => m.elementId)).size,
  skipped,
});

describe('the find and replace panel', () => {
  function panel(
    api = fakeApi(),
    scopes = [{ id: 'c1', label: 'Orders' }],
  ): { api: Fake; onChanged: ReturnType<typeof vi.fn>; onClose: ReturnType<typeof vi.fn> } {
    const onChanged = vi.fn();
    const onClose = vi.fn();
    render(
      <FindReplacePanel
        api={api}
        workspaceId="w"
        scopes={scopes}
        unsaved={['u1', 'u2']}
        onChanged={onChanged}
        onClose={onClose}
      />,
    );
    return { api, onChanged, onClose };
  }
  const type = (label: string, value: string): void => {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  };

  it('Given a text, when typed, then the preview is asked with the options and the unsaved elements and is shown by element and field', async () => {
    const api = fakeApi();
    api.preview.mockResolvedValue({
      ok: true,
      value: preview([match('r1', 'url'), match('r1', 'headers'), match('r2', 'url')], [{ id: 'u1', name: 'Draft' }]),
    });
    panel(api);
    expect(api.preview).not.toHaveBeenCalled();
    type('Find', 'staging');
    type('Replace with', 'production');
    fireEvent.click(screen.getByLabelText('Regular expression'));
    fireEvent.click(screen.getByLabelText('Match case'));
    fireEvent.click(screen.getByLabelText('Whole word'));
    fireEvent.click(screen.getByLabelText('URLs'));
    fireEvent.click(screen.getByLabelText('Requests'));
    fireEvent.change(screen.getByLabelText('Scope'), { target: { value: 'c1' } });
    const section = await screen.findByRole('region', { name: 'name-r1' });
    expect(within(section).getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByText('3 matches in 2 elements.')).toBeTruthy();
    expect(screen.getByRole('note').textContent).toContain('Draft');
    expect(api.preview).toHaveBeenLastCalledWith(
      'w',
      {
        find: 'staging',
        replace: 'production',
        regex: true,
        caseSensitive: true,
        wholeWord: true,
        fields: ['url'],
        kinds: ['request'],
        scopeId: 'c1',
      },
      ['u1', 'u2'],
    );
  });

  it('Given a pattern that is not valid, when previewed, then the reason is shown and nothing can be replaced', async () => {
    const api = fakeApi();
    api.preview.mockResolvedValue({ ok: false, message: 'Invalid regular expression' });
    panel(api);
    type('Find', '(');
    expect((await screen.findByRole('alert')).textContent).toBe('Invalid regular expression');
    expect(screen.queryByRole('button', { name: 'Replace all' })).toBeNull();
  });

  it('Given a match that is unticked, when Replace selected runs, then only the others are replaced and Undo takes the change back', async () => {
    const api = fakeApi();
    api.preview.mockResolvedValue({ ok: true, value: preview([match('r1', 'url'), match('r2', 'url')]) });
    api.replace.mockResolvedValue({
      ok: true,
      value: { replaced: 1, elements: 1, skipped: [], entryIds: ['e1', 'e2'] },
    });
    api.undo.mockResolvedValue({ ok: true, value: {} });
    const { onChanged } = panel(api);
    type('Find', 'staging');
    fireEvent.click(await screen.findByLabelText('Replace in name-r1 URL'));
    fireEvent.click(screen.getByRole('button', { name: 'Replace selected' }));
    await screen.findByText(/Replaced 1 in 1 elements\./);
    expect(api.replace).toHaveBeenCalledWith(
      'w',
      expect.objectContaining({ find: 'staging' }),
      ['u1', 'u2'],
      [{ elementId: 'r2', field: 'url' }],
    );
    expect(onChanged).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await screen.findByText('The replace was undone.');
    expect(api.undo).toHaveBeenCalledWith(['e1', 'e2']);
    expect(onChanged).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('Given matches, when every one is unticked, then Replace selected is off; Replace all replaces every match', async () => {
    const api = fakeApi();
    api.preview.mockResolvedValue({ ok: true, value: preview([match('r1', 'url')]) });
    api.replace.mockResolvedValue({ ok: true, value: { replaced: 1, elements: 1, skipped: [], entryIds: ['e1'] } });
    panel(api);
    type('Find', 'staging');
    const only = await screen.findByLabelText('Replace in name-r1 URL');
    fireEvent.click(only);
    expect(screen.getByRole('button', { name: 'Replace selected' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(only);
    expect(screen.getByRole('button', { name: 'Replace selected' }).hasAttribute('disabled')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Replace all' }));
    await screen.findByText(/Replaced 1 in 1 elements\./);
    expect(api.replace).toHaveBeenCalledWith('w', expect.anything(), ['u1', 'u2'], undefined);
  });

  it('Given a replace or an undo that is refused, then the reason is shown', async () => {
    const api = fakeApi();
    api.preview.mockResolvedValue({ ok: true, value: preview([match('r1', 'url')]) });
    api.replace.mockResolvedValueOnce({ ok: false, message: 'Not now.' });
    api.replace.mockResolvedValueOnce({ ok: true, value: { replaced: 1, elements: 1, skipped: [], entryIds: ['e1'] } });
    api.undo.mockResolvedValue({ ok: false, message: 'Too late.' });
    const { onChanged } = panel(api);
    type('Find', 'staging');
    fireEvent.click(await screen.findByRole('button', { name: 'Replace all' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Not now.');
    fireEvent.click(screen.getByRole('button', { name: 'Replace all' }));
    await screen.findByText(/Replaced 1 in 1 elements\./);
    expect(screen.queryByText('Not now.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Too late.');
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it('Given no match, when previewed, then it says so and offers no replace; Close closes the panel', async () => {
    const api = fakeApi();
    api.preview.mockResolvedValue({ ok: true, value: preview([]) });
    const { onClose } = panel(api);
    type('Find', 'nothing');
    expect(await screen.findByText('0 matches in 0 elements.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Replace all' })).toBeNull();
    type('Find', '');
    expect(screen.queryByText('0 matches in 0 elements.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(screen.getByLabelText('Find'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
