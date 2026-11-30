// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { createRequest, type HttpRequest } from '@api-client/requests';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { RequestEditor } from './request-editor.js';
import { createPresetsApi, type Preset, type PresetsApi } from './presets-api.js';
import { currentCompletions, startCompletion } from '@codemirror/autocomplete';
import { act } from '@testing-library/react';
import { fieldValue, setField, viewOf } from '../../test-support/fields.js';

afterEach(cleanup);

function Editor({ presets }: { readonly presets?: PresetsApi }): ReactNode {
  const [request, setRequest] = useState<HttpRequest>(createRequest('http'));
  return (
    <RequestEditor
      request={{ ...request, url: 'https://api.example.com/v1' }}
      customMethods={[]}
      onChange={setRequest}
      onRememberMethod={() => undefined}
      {...(presets === undefined ? {} : { presets })}
    />
  );
}

const openHeaders = (): void => {
  fireEvent.click(screen.getByRole('tab', { name: /^Headers/ }));
};
const type = (label: string, value: string): void => {
  setField(screen.getByLabelText(label), value);
};

/** The labels the open completion of a field offers once it has answered. */
const offered = async (label: string): Promise<string[]> => {
  const element = screen.getByLabelText(label);
  const view = viewOf(element);
  act(() => {
    startCompletion(view);
  });
  await waitFor(() => {
    expect(currentCompletions(view.state).length).toBeGreaterThan(0);
  });
  return currentCompletions(view.state).map((completion) => completion.label);
};

/** An in-memory presets API with the same answers as the real one. */
function memoryPresets(initial: Preset[] = []): PresetsApi & { readonly stored: Preset[] } {
  const stored = [...initial];
  let n = 0;
  return {
    stored,
    list: () => Promise.resolve([...stored]),
    save: ({ id, name, headers }) => {
      if (name.trim() === '') return Promise.resolve({ ok: false, problem: 'NAME_EMPTY' });
      if (headers.length === 0) return Promise.resolve({ ok: false, problem: 'SOMETHING_NEW' });
      const preset = { id: id ?? `p${String((n += 1))}`, name, headers };
      const at = stored.findIndex((candidate) => candidate.id === preset.id);
      if (at === -1) stored.push(preset);
      else stored[at] = preset;
      return Promise.resolve({ ok: true, preset });
    },
    remove: (id) => {
      const at = stored.findIndex((candidate) => candidate.id === id);
      if (at !== -1) stored.splice(at, 1);
      return Promise.resolve(at !== -1);
    },
  };
}

describe('Headers tab', () => {
  it('Given no headers, when the tab is opened, then it has a table with names and values to complete and the title has no count', () => {
    render(<Editor />);
    expect(screen.getByRole('tab', { name: 'Headers' })).toBeTruthy();
    openHeaders();
    expect(screen.getByRole('region', { name: 'Headers' })).toBeTruthy();
  });

  it('Given the Key field, when completion is asked for, then header names are offered', async () => {
    render(<Editor />);
    openHeaders();
    expect(await offered('Key 1')).toContain('Content-Type');
  });

  it('Given a Content-Type key, when its value is completed, then the media types are offered and the title counts enabled headers', async () => {
    render(<Editor />);
    openHeaders();
    type('Key 1', 'Content-Type');
    expect(await offered('Value 1')).toContain('application/json');
    expect(screen.getByRole('tab', { name: 'Headers (1)' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Enable row 1'));
    expect(screen.getByRole('tab', { name: 'Headers' })).toBeTruthy();
  });
});

describe('hidden headers', () => {
  it('Given Hidden headers is on, when the generated headers are listed, then each shows who sets it and the host of the URL', () => {
    render(<Editor />);
    openHeaders();
    expect(screen.queryByRole('table', { name: 'Hidden headers' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Hidden headers'));
    const table = screen.getByRole('table', { name: 'Hidden headers' });
    for (const name of ['User-Agent', 'Accept', 'Accept-Encoding', 'Connection', 'Host', 'Cache-Control']) {
      expect(within(table).getByText(name)).toBeTruthy();
    }
    expect(within(table).getByText('api.example.com')).toBeTruthy();
    const origin = within(table).getAllByText('Settings')[0]?.closest('td');
    expect(origin?.getAttribute('title')).toBe('Set by settings: Settings');
    expect(within(table).getAllByText('Sent').length).toBeGreaterThan(0);
  });

  it('Given a generated header, when it is switched off, then it is not sent and shows as not sent; switching it on restores it', () => {
    render(<Editor />);
    openHeaders();
    fireEvent.click(screen.getByLabelText('Hidden headers'));
    fireEvent.click(screen.getByLabelText('Send User-Agent'));
    const row = screen.getByText('User-Agent').closest('tr');
    expect(within(row as HTMLElement).getByText('Not sent')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Send User-Agent'));
    expect(within(screen.getByText('User-Agent').closest('tr') as HTMLElement).getByText('Sent')).toBeTruthy();
  });

  it('Given the user adds the same header as a generated one, when both exist, then the user header wins and the table says so', () => {
    render(<Editor />);
    openHeaders();
    fireEvent.click(screen.getByLabelText('Hidden headers'));
    type('Key 1', 'user-agent');
    type('Value 1', 'mine');
    const row = screen.getByText('User-Agent').closest('tr');
    expect(within(row as HTMLElement).getByText('Overridden by your header')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Send User-Agent').disabled).toBe(true);
    expect(screen.getByRole('list', { name: 'Overridden headers' }).textContent).toContain(
      'User-Agent: your value wins over the generated one',
    );
  });
});

describe('presets', () => {
  it('Given no presets api, when the Headers tab is opened, then there is no Presets menu', () => {
    render(<Editor />);
    openHeaders();
    expect(screen.queryByRole('button', { name: 'Presets' })).toBeNull();
  });

  it('Given Manage Presets, when a preset with three headers is created and applied, then the three headers are added to the request', async () => {
    const api = memoryPresets();
    render(<Editor presets={api} />);
    openHeaders();
    fireEvent.click(screen.getByRole('button', { name: 'Presets' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Manage Presets' }));
    fireEvent.change(screen.getByLabelText('Preset name'), { target: { value: 'Json API' } });
    fireEvent.change(screen.getByLabelText('Preset headers (one key:value per line)'), {
      target: { value: 'Accept:application/json\nX-One:1\nX-Two:2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create preset' }));
    await waitFor(() => {
      expect(screen.getByRole('list', { name: 'Presets' }).textContent).toContain('Json API (3 headers)');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Presets' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Apply Json API' }));
    expect(screen.getByRole('tab', { name: 'Headers (3)' })).toBeTruthy();
    expect(fieldValue(screen.getByLabelText('Key 2'))).toBe('X-One');
  });

  it('Given a refused preset, when it is saved, then the reason is shown; an unknown reason is shown as it is', async () => {
    const api = memoryPresets();
    render(<Editor presets={api} />);
    openHeaders();
    fireEvent.click(screen.getByRole('button', { name: 'Presets' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Manage Presets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create preset' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Give the preset a name.');
    fireEvent.change(screen.getByLabelText('Preset name'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create preset' }));
    expect((await screen.findByRole('alert')).textContent).toBe('SOMETHING_NEW');
  });

  it('Given an existing preset, when it is edited and deleted, then the list follows and Escape closes the dialog', async () => {
    const api = memoryPresets([{ id: 'p0', name: 'Old', headers: [{ key: 'X-A', value: '1' }] }]);
    render(<Editor presets={api} />);
    openHeaders();
    fireEvent.click(screen.getByRole('button', { name: 'Presets' }));
    expect(await screen.findByRole('menuitem', { name: 'Apply Old' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Manage Presets' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Old' }));
    expect(screen.getByLabelText<HTMLInputElement>('Preset name').value).toBe('Old');
    fireEvent.change(screen.getByLabelText('Preset name'), { target: { value: 'New' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save preset' }));
    await waitFor(() => {
      expect(screen.getByRole('list', { name: 'Presets' }).textContent).toContain('New (1 headers)');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete New' }));
    await waitFor(() => {
      expect(screen.getByRole('list', { name: 'Presets' }).textContent).toBe('');
    });
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Manage Presets' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('presets api', () => {
  it('Given the channels, when the api lists, saves and removes, then it asks the main process and unwraps the answers', async () => {
    const calls: [string, unknown][] = [];
    const invoke: Invoke = (channel, request) => {
      calls.push([channel, request]);
      const answers: Record<string, unknown> = {
        'network.presets.list': { presets: [{ id: 'a', name: 'A', headers: [] }] },
        'network.presets.save': { ok: false, problem: 'NAME_TAKEN' },
        'network.presets.delete': { removed: true },
      };
      return Promise.resolve({ ok: true, value: answers[channel] });
    };
    const api = createPresetsApi(invoke);
    expect(await api.list()).toEqual([{ id: 'a', name: 'A', headers: [] }]);
    expect(await api.save({ name: 'A', headers: [{ key: 'K', value: 'v' }] })).toEqual({
      ok: false,
      problem: 'NAME_TAKEN',
    });
    expect(await api.save({ id: 'a', name: 'A', headers: [] })).toEqual({ ok: false, problem: 'NAME_TAKEN' });
    expect(await api.remove('a')).toBe(true);
    expect(calls.map(([channel]) => channel)).toEqual([
      'network.presets.list',
      'network.presets.save',
      'network.presets.save',
      'network.presets.delete',
    ]);
    expect(calls[1]?.[1]).toEqual({ name: 'A', headers: [{ key: 'K', value: 'v' }] });
    expect(calls[2]?.[1]).toMatchObject({ id: 'a' });
  });
});
