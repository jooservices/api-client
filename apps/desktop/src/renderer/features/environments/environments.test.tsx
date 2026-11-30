// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MainWindow } from '../../shell/main-window.js';
import {
  createEnvironmentsApi,
  type EnvironmentsApi,
  type EnvironmentView,
  type Pin,
  type ScopeWhere,
  type TableOutcome,
  type VariableRow,
} from './api.js';
import { CollectionVariables } from './collection-variables.js';
import { colorOf } from './colors.js';
import { ColorDot } from './environment-parts.js';
import { EnvironmentSelector, EnvironmentsPane } from './environment-views.js';
import { PinChanged } from './pin-context.js';
import { useEnvironments } from './use-environments.js';
import { VariablesTable, fromBulk, toBulk } from './variables-table.js';

afterEach(cleanup);

const row = (name: string, initial: string, current = initial): VariableRow => ({
  name,
  initialValue: initial,
  currentValue: current,
  enabled: true,
  description: '',
  type: 'default',
});

type Change = Parameters<EnvironmentsApi['change']>[0];

/** An in-memory environments api; `calls` records what the window asked for. */
class Fake implements EnvironmentsApi {
  public environments: EnvironmentView[] = [];
  public globals: VariableRow[] = [];
  public collection: VariableRow[] = [];
  public pins = new Map<string, Pin>();
  public readonly calls: string[] = [];
  public refuse: string | undefined;

  public add(name: string, color: EnvironmentView['color'] = 'none', variables: VariableRow[] = []): EnvironmentView {
    const environment: EnvironmentView = {
      id: `e${String(this.environments.length + 1)}`,
      workspaceId: 'w1',
      name,
      color,
      protected: false,
      variables,
    };
    this.environments.push(environment);
    return environment;
  }

  public list(): Promise<readonly EnvironmentView[]> {
    this.calls.push('list');
    return Promise.resolve([...this.environments]);
  }

  public change(change: Change): Promise<import('./api.js').ChangeOutcome> {
    this.calls.push(change.action);
    if (this.refuse !== undefined) {
      const problem = this.refuse;
      this.refuse = undefined;
      return Promise.resolve({ ok: false, problem });
    }
    let changedId: string | undefined;
    if (change.action === 'create') changedId = this.add(change.name).id;
    else if (change.action === 'duplicate') {
      const found = this.environments.find((environment) => environment.id === change.id);
      changedId = this.add(`${String(found?.name)} copy`, found?.color, [...(found?.variables ?? [])]).id;
    } else if (change.action === 'remove') {
      this.environments = this.environments.filter((environment) => environment.id !== change.id);
    } else {
      changedId = change.id;
      this.environments = this.environments.map((environment) =>
        environment.id === change.id ? this.apply(environment, change) : environment,
      );
    }
    return Promise.resolve({
      ok: true,
      environments: [...this.environments],
      ...(changedId === undefined ? {} : { changedId }),
    });
  }

  public pin(
    collectionId: string,
    environmentId: string | undefined,
    isDefault: boolean,
  ): Promise<{ ok: boolean; pin?: Pin | undefined }> {
    this.calls.push('pin');
    if (environmentId === undefined) {
      this.pins.delete(collectionId);
      return Promise.resolve({ ok: true });
    }
    const pin = { environmentId, isDefault };
    this.pins.set(collectionId, pin);
    return Promise.resolve({ ok: true, pin });
  }

  public pinOf(elementId: string): Promise<Pin | undefined> {
    this.calls.push('pinOf');
    return Promise.resolve(this.pins.get(elementId));
  }

  public table(where: ScopeWhere, action: 'get' | 'persistAll' | 'resetAll'): Promise<TableOutcome> {
    this.calls.push(`table ${where.scope} ${action}`);
    const rows = where.scope === 'global' ? this.globals : this.collection;
    const next =
      action === 'persistAll'
        ? rows.map((r) => ({ ...r, initialValue: r.currentValue }))
        : action === 'resetAll'
          ? rows.map((r) => ({ ...r, currentValue: r.initialValue }))
          : rows;
    this.store(where, next);
    return Promise.resolve({ ok: true, variables: next });
  }

  public saveTable(where: ScopeWhere, variables: readonly VariableRow[]): Promise<TableOutcome> {
    this.calls.push(`save ${where.scope}`);
    if (this.refuse !== undefined) {
      const problem = this.refuse;
      this.refuse = undefined;
      return Promise.resolve({ ok: false, problem });
    }
    this.store(where, [...variables]);
    return Promise.resolve({ ok: true, variables });
  }

  private store(where: ScopeWhere, rows: VariableRow[]): void {
    if (where.scope === 'global') this.globals = rows;
    else this.collection = rows;
  }

  private apply(environment: EnvironmentView, change: Change): EnvironmentView {
    if (change.action === 'rename') return { ...environment, name: change.name };
    if (change.action === 'color') return { ...environment, color: change.color as EnvironmentView['color'] };
    if (change.action === 'protected') return { ...environment, protected: change.value };
    if (change.action === 'saveVariables') return { ...environment, variables: change.variables };
    if (change.action === 'persistAll')
      return { ...environment, variables: environment.variables.map((r) => ({ ...r, initialValue: r.currentValue })) };
    return { ...environment, variables: environment.variables.map((r) => ({ ...r, currentValue: r.initialValue })) };
  }
}

describe('colours', () => {
  it('Given the colour names, when asked for their CSS colour, then none has none and the others have one; the dot shows it', () => {
    expect(colorOf('none')).toBeUndefined();
    expect(colorOf('red')).toBe('#d93025');
    const { container } = render(<ColorDot color="green" />);
    expect(container.querySelector('span')?.getAttribute('style')).toContain('rgb(24, 128, 56)');
    const none = render(<ColorDot color="none" />);
    expect(none.container.querySelector('span')?.getAttribute('style')).not.toContain('rgb(24, 128, 56)');
  });

  it('Given a protected environment, when its dot is shown, then it is red whatever colour the environment has', () => {
    const { container } = render(<ColorDot color="green" protectedEnv />);
    expect(container.querySelector('span')?.getAttribute('style')).toContain('rgb(217, 48, 37)');
    expect(container.querySelector('span')?.getAttribute('style')).not.toContain('rgb(24, 128, 56)');
  });
});

describe('bulk edit text', () => {
  it('Given variables, when turned into bulk text and back, then names and initial values survive and the other fields are kept', () => {
    const rows = [{ ...row('a', '1', 'x'), description: 'd' }, row('b', '2')];
    expect(toBulk(rows)).toBe('a: 1\nb: 2');
    const back = fromBulk('a: 9\n\nb\nc: 3: four', rows);
    expect(back).toEqual([
      { ...rows[0], initialValue: '9', currentValue: 'x' },
      { ...rows[1], initialValue: '', currentValue: '' },
      { ...row('c', '3: four') },
    ]);
  });

  it('Given a variable whose current value equals its initial value, when its value changes in bulk, then the current value follows', () => {
    expect(fromBulk('a: 2', [row('a', '1')])[0]).toMatchObject({ initialValue: '2', currentValue: '2' });
  });
});

function table(overrides: Partial<React.ComponentProps<typeof VariablesTable>> = {}): ReactNode {
  return (
    <VariablesTable
      label="Test"
      variables={[row('host', 'a.test', 'b.test'), row('token', 't')]}
      onSave={() => Promise.resolve(undefined)}
      onPersistAll={() => Promise.resolve()}
      onResetAll={() => Promise.resolve()}
      {...overrides}
    />
  );
}

describe('variables table', () => {
  it('Given variables, when shown, then each has variable, type, initial value, current value, enabled and description', () => {
    render(table());
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers).toEqual(['Enabled', 'Variable', 'Type', 'Initial value', 'Current value', 'Description', '']);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Initial value host' }).value).toBe('a.test');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Current value host' }).value).toBe('b.test');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Type host' }).disabled).toBe(true);
  });

  it('Given the filter, when a word is typed, then only the variables with that word in the name or description show', () => {
    render(table({ variables: [{ ...row('host', '1'), description: 'the server' }, row('token', '2')] }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter variables' }), { target: { value: 'SERVER' } });
    expect(screen.queryByRole('textbox', { name: 'Initial value token' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Initial value host' })).toBeTruthy();
  });

  it('Given edits, when a row is changed, added and deleted, then Save sends the table and the unsaved note goes away', async () => {
    const saved: (readonly VariableRow[])[] = [];
    render(
      table({
        onSave: (rows) => {
          saved.push(rows);
          return Promise.resolve(undefined);
        },
      }),
    );
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Current value host' }), { target: { value: 'c.test' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Initial value token' }), { target: { value: 'tt' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Description host' }), { target: { value: 'desc' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Enabled token' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add variable' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Variable 3' }), { target: { value: 'new' } });
    fireEvent.click(screen.getByRole('button', { name: 'Delete token' }));
    expect(screen.getByRole('status').textContent).toBe('Unsaved changes');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(saved).toHaveLength(1);
    });
    expect(saved[0]?.map((r) => [r.name, r.currentValue, r.description])).toEqual([
      ['host', 'c.test', 'desc'],
      ['new', '', ''],
    ]);
  });

  it('Given a table the main process refuses, when saved, then the reason shows; an unknown reason has a general text', async () => {
    const answers = ['NAME_TAKEN', 'SOMETHING'];
    render(table({ onSave: () => Promise.resolve(answers.shift()) }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Variable 1' }), { target: { value: 'token' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Two variables have the same name.');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('The variables could not be saved.');
    });
  });

  it('Given Persist all and Reset all, when pressed, then each is asked for', () => {
    const onPersistAll = vi.fn(() => Promise.resolve());
    const onResetAll = vi.fn(() => Promise.resolve());
    render(table({ onPersistAll, onResetAll }));
    fireEvent.click(screen.getByRole('button', { name: 'Persist all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }));
    expect(onPersistAll).toHaveBeenCalledOnce();
    expect(onResetAll).toHaveBeenCalledOnce();
  });

  it('Given the bulk edit, when lines are edited and applied, then the table is saved from them; a refusal keeps the editor and the way back works', async () => {
    const answers: (string | undefined)[] = ['NAME_INVALID', undefined];
    const saved: (readonly VariableRow[])[] = [];
    render(
      table({
        onSave: (rows) => {
          saved.push(rows);
          return Promise.resolve(answers.shift());
        },
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Bulk edit' }));
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Bulk edit' });
    expect(box.value).toBe('host: a.test\ntoken: t');
    fireEvent.change(box, { target: { value: 'a b: 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A variable name cannot be empty or contain spaces or braces.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Key-value edit' }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bulk edit' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Bulk edit' }), { target: { value: 'x: 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => {
      expect(screen.queryByRole('textbox', { name: 'Bulk edit' })).toBeNull();
    });
    expect(saved.at(-1)?.map((r) => r.name)).toEqual(['x']);
  });
});

describe('api over the channels', () => {
  it('Given a bridge, when every call is made, then each channel is used and refusals become problems', async () => {
    const seen: string[] = [];
    const invoke: Invoke = (channel, request) => {
      seen.push(channel);
      const r = request as { action?: string; collectionId?: string; environmentId?: string };
      const bad = r.action === 'rename';
      switch (channel) {
        case 'environments.list':
          return Promise.resolve({ ok: true, value: { environments: [] } });
        case 'environments.change':
          return Promise.resolve({
            ok: true,
            value: bad ? { ok: false, problem: 'NAME_TAKEN' } : { ok: true, environments: [] },
          });
        case 'environments.pin':
          return Promise.resolve({
            ok: true,
            value:
              r.collectionId === 'bad'
                ? { ok: false, problem: 'NOT_FOUND' }
                : { ok: true, pin: { environmentId: 'e', isDefault: false } },
          });
        case 'environments.pinOf':
          return Promise.resolve({ ok: true, value: {} });
        case 'variables.scope':
          return Promise.resolve({ ok: true, value: { ok: true, variables: [] } });
        default:
          return Promise.resolve({ ok: true, value: { ok: false, problem: 'NO_SCOPE' } });
      }
    };
    const api = createEnvironmentsApi(invoke);
    expect(await api.list('w')).toEqual([]);
    expect(await api.change({ action: 'create', workspaceId: 'w', name: 'A' })).toEqual({ ok: true, environments: [] });
    expect(await api.change({ action: 'rename', id: 'x', name: 'A' })).toEqual({ ok: false, problem: 'NAME_TAKEN' });
    expect(await api.pin('c', 'e', false)).toEqual({ ok: true, pin: { environmentId: 'e', isDefault: false } });
    expect(await api.pin('bad', undefined, false)).toEqual({ ok: false });
    expect(await api.pinOf('x')).toBeUndefined();
    expect(await api.table({ scope: 'global', workspaceId: 'w', elementId: 'e' }, 'get')).toEqual({
      ok: true,
      variables: [],
    });
    expect(await api.saveTable({ scope: 'collection' }, [])).toEqual({ ok: false, problem: 'NO_SCOPE' });
    expect(seen).toContain('variables.saveScope');
  });
});

describe('api when the main process does not answer', () => {
  it('Given a bridge that answers nothing, when the list and the pin are read, then there are no environments and no pin', async () => {
    const api = createEnvironmentsApi(() => Promise.reject(new Error('no answer')));
    expect(await api.list('w')).toEqual([]);
    expect(await api.pinOf('x')).toBeUndefined();
  });
});

describe('environments in the window', () => {
  const setup = (): { api: Fake; ui: () => ReactNode } => {
    const api = new Fake();
    api.add('Staging', 'green', [row('host', 'staging.test', 'staging.test')]);
    api.add('Prod', 'red');
    api.globals = [row('g', '1')];
    return { api, ui: () => <MainWindow banner={null} workspaceId="w1" environments={{ api }} /> };
  };

  it('Given environments, when the window opens, then the selector lists them with a search and selecting one marks it active', async () => {
    const { ui } = setup();
    render(ui());
    const group = await screen.findByRole('group', { name: 'Environment' });
    expect(within(group).getByRole('button', { name: /No environment/ })).toBeTruthy();
    fireEvent.click(within(group).getByRole('button', { name: /No environment/ }));
    const list = await screen.findByRole('listbox', { name: 'Environments' });
    fireEvent.change(within(list).getByRole('searchbox', { name: 'Search environments' }), {
      target: { value: 'sta' },
    });
    expect(within(list).queryByRole('option', { name: 'Prod' })).toBeNull();
    fireEvent.click(within(list).getByRole('option', { name: 'Staging' }));
    expect(within(group).getByRole('button', { name: /Staging/ })).toBeTruthy();
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(within(group).getByRole('button', { name: /Staging/ }));
    fireEvent.click(screen.getByRole('option', { name: 'No environment' }));
    expect(within(group).getByRole('button', { name: /No environment/ })).toBeTruthy();
  });

  it('Given the active environment has a colour, when it is selected, then the workbench border shows it', async () => {
    const { ui } = setup();
    const { container } = render(ui());
    expect(container.querySelector('[data-environment-color]')?.getAttribute('data-environment-color')).toBe('none');
    const group = await screen.findByRole('group', { name: 'Environment' });
    fireEvent.click(within(group).getByRole('button', { name: /No environment/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Staging' }));
    expect(container.querySelector('[data-environment-color]')?.getAttribute('data-environment-color')).toBe('#188038');
  });

  it('Given an environment marked protected in its editor, when it is active, then the window has a red frame and a bar and the list says Protected', async () => {
    const { api, ui } = setup();
    const { container } = render(ui());
    const frame = (): string | null | undefined =>
      container.querySelector('[data-environment-protected]')?.getAttribute('data-environment-protected');
    expect(frame()).toBe('false');
    expect(screen.queryByRole('status', { name: 'Protected environment' })).toBeNull();
    fireEvent.click(await screen.findByRole('tab', { name: 'Environments' }));
    const panel = await screen.findByRole('region', { name: 'Environments' });
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Staging' }));
    const editor = await screen.findByRole('dialog', { name: 'Environment Staging' });
    fireEvent.click(within(editor).getByRole('checkbox', { name: /Protected environment/ }));
    await waitFor(() => {
      expect(api.environments[0]?.protected).toBe(true);
    });
    fireEvent.click(within(editor).getByRole('button', { name: 'Close' }));
    expect(within(panel).getByText('Protected')).toBeTruthy();
    expect(frame()).toBe('false');
    fireEvent.click(await within(panel).findByRole('button', { name: /^Staging/ }));
    const bar = await screen.findByRole('status', { name: 'Protected environment' });
    expect(bar.textContent).toContain('Staging');
    expect(frame()).toBe('true');
    expect(container.querySelector('[data-environment-protected="true"]')?.getAttribute('style')).toContain(
      'border: 4px solid rgb(217, 48, 37)',
    );
    const group = screen.getByRole('group', { name: 'Environment' });
    expect(within(group).getByText('Protected')).toBeTruthy();
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Staging' }));
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Environment Staging' })).getByRole('checkbox', {
        name: /Protected environment/,
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('status', { name: 'Protected environment' })).toBeNull();
    });
    expect(frame()).toBe('false');
  });

  it('Given the Environments panel, when environments are created, duplicated, edited and deleted, then each change shows in the list', async () => {
    const { api, ui } = setup();
    render(ui());
    fireEvent.click(await screen.findByRole('tab', { name: 'Environments' }));
    const panel = await screen.findByRole('region', { name: 'Environments' });
    await within(panel).findByRole('button', { name: 'Edit Staging' });
    fireEvent.change(within(panel).getByRole('textbox', { name: 'New environment name' }), { target: { value: 'QA' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Create environment' }));
    const editor = await screen.findByRole('dialog', { name: 'Environment QA' });
    expect(api.environments.map((e) => e.name)).toEqual(['Staging', 'Prod', 'QA']);
    fireEvent.click(within(editor).getByRole('button', { name: 'Close' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Duplicate Prod' }));
    await within(panel).findByRole('button', { name: 'Edit Prod copy' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete Prod copy' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Confirm delete Prod copy' }));
    await waitFor(() => {
      expect(within(panel).queryByRole('button', { name: 'Edit Prod copy' })).toBeNull();
    });
    expect(within(panel).getByRole<HTMLButtonElement>('button', { name: 'Export Staging' }).disabled).toBe(true);
    expect(within(panel).getByRole<HTMLButtonElement>('button', { name: 'Import' }).disabled).toBe(true);
  });

  it('Given a refused name, when an environment is created, then the reason shows', async () => {
    const { api, ui } = setup();
    render(ui());
    fireEvent.click(await screen.findByRole('tab', { name: 'Environments' }));
    const panel = await screen.findByRole('region', { name: 'Environments' });
    api.refuse = 'NAME_TAKEN';
    fireEvent.change(within(panel).getByRole('textbox', { name: 'New environment name' }), {
      target: { value: 'Staging' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Create environment' }));
    expect((await within(panel).findByRole('alert')).textContent).toBe('An environment with this name exists.');
    api.refuse = 'OTHER';
    fireEvent.click(within(panel).getByRole('button', { name: 'Create environment' }));
    await waitFor(() => {
      expect(within(panel).getByRole('alert').textContent).toBe('The change could not be made.');
    });
  });

  it('Given the environment editor, when it renames, recolours, saves the table and persists and resets all, then each reaches the api', async () => {
    const { api, ui } = setup();
    render(ui());
    fireEvent.click(await screen.findByRole('tab', { name: 'Environments' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Staging' }));
    const editor = await screen.findByRole('dialog', { name: 'Environment Staging' });
    const name = within(editor).getByRole('textbox', { name: 'Name' });
    fireEvent.blur(name);
    expect(api.calls).not.toContain('rename');
    api.refuse = 'NAME_TAKEN';
    fireEvent.change(name, { target: { value: 'Prod' } });
    fireEvent.blur(name);
    expect((await within(editor).findByRole('alert')).textContent).toBe('An environment with this name exists.');
    fireEvent.change(name, { target: { value: 'Stage' } });
    fireEvent.blur(name);
    await screen.findByRole('dialog', { name: 'Environment Stage' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Colour' }), { target: { value: 'blue' } });
    await waitFor(() => {
      expect(api.environments[0]?.color).toBe('blue');
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Current value host' }), { target: { value: 'changed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.environments[0]?.variables[0]?.currentValue).toBe('changed');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Persist all' }));
    await waitFor(() => {
      expect(api.environments[0]?.variables[0]?.initialValue).toBe('changed');
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Current value host' }), { target: { value: 'again' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.environments[0]?.variables[0]?.currentValue).toBe('again');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }));
    await waitFor(() => {
      expect(api.environments[0]?.variables[0]?.currentValue).toBe('changed');
    });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Given the refusal of a saved table, when the editor saves, then the reason shows in the table', async () => {
    const { api, ui } = setup();
    render(ui());
    fireEvent.click(await screen.findByRole('tab', { name: 'Environments' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Staging' }));
    const editor = await screen.findByRole('dialog', { name: 'Environment Staging' });
    fireEvent.change(within(editor).getByRole('textbox', { name: 'Variable 1' }), { target: { value: 'a b' } });
    api.refuse = 'NAME_INVALID';
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }));
    expect((await within(editor).findByRole('alert')).textContent).toContain('cannot be empty');
  });

  it('Given the Globals item of the footer, when it is opened, then the globals of the workspace are edited like an environment', async () => {
    const { api, ui } = setup();
    render(ui());
    fireEvent.click(await screen.findByRole('button', { name: 'Tools' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Globals' }));
    const dialog = await screen.findByRole('dialog', { name: 'Globals' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Current value g' }), { target: { value: '2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.globals[0]?.currentValue).toBe('2');
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Persist all' }));
    await waitFor(() => {
      expect(api.globals[0]?.initialValue).toBe('2');
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Current value g' }), { target: { value: '3' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.globals[0]?.currentValue).toBe('3');
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset all' }));
    await waitFor(() => {
      expect(api.globals[0]?.currentValue).toBe('2');
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Given the quick look, when it is opened with and without an active environment, then it shows the environment and the globals with inline edit', async () => {
    const { api, ui } = setup();
    render(ui());
    const group = await screen.findByRole('group', { name: 'Environment' });
    fireEvent.click(within(group).getByRole('button', { name: 'Quick look' }));
    const none = await screen.findByRole('dialog', { name: 'Environment quick look' });
    expect(within(none).getByText('No environment is active.')).toBeTruthy();
    expect(within(none).getByRole<HTMLInputElement>('textbox', { name: 'Globals g' }).value).toBe('1');
    fireEvent.blur(within(none).getByRole('textbox', { name: 'Globals g' }));
    fireEvent.change(within(none).getByRole('textbox', { name: 'Globals g' }), { target: { value: '9' } });
    fireEvent.blur(within(none).getByRole('textbox', { name: 'Globals g' }));
    await waitFor(() => {
      expect(api.globals[0]?.currentValue).toBe('9');
    });
    fireEvent.click(within(none).getByRole('button', { name: 'Close' }));
    fireEvent.click(within(group).getByRole('button', { name: /No environment/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Staging' }));
    fireEvent.click(within(group).getByRole('button', { name: 'Quick look' }));
    const look = await screen.findByRole('dialog', { name: 'Environment quick look' });
    const host = within(look).getByRole('textbox', { name: 'Environment Staging host' });
    fireEvent.change(host, { target: { value: 'edited.test' } });
    fireEvent.blur(host);
    await waitFor(() => {
      expect(api.environments[0]?.variables[0]?.currentValue).toBe('edited.test');
    });
    fireEvent.keyDown(look, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Given an environment without variables as the active one, when the quick look edits, then nothing is saved', async () => {
    const { api, ui } = setup();
    render(ui());
    const group = await screen.findByRole('group', { name: 'Environment' });
    fireEvent.click(within(group).getByRole('button', { name: /No environment/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Prod' }));
    fireEvent.click(within(group).getByRole('button', { name: 'Quick look' }));
    const look = await screen.findByRole('dialog', { name: 'Environment quick look' });
    expect(within(look).getByText('No variables.')).toBeTruthy();
    expect(api.calls).not.toContain('saveVariables');
  });

  it('Given 100 environments, when one is selected, then the switch takes under 100 ms', async () => {
    const api = new Fake();
    for (let i = 0; i < 100; i++) api.add(`Env ${String(i)}`, 'blue', [row('a', '1')]);
    render(<MainWindow banner={null} workspaceId="w1" environments={{ api }} />);
    const group = await screen.findByRole('group', { name: 'Environment' });
    fireEvent.click(within(group).getByRole('button', { name: /No environment/ }));
    const option = await screen.findByRole('option', { name: 'Env 57' });
    const started = performance.now();
    fireEvent.click(option);
    const elapsed = performance.now() - started;
    expect(within(group).getByRole('button', { name: /Env 57/ })).toBeTruthy();
    expect(elapsed).toBeLessThan(100);
  });

  it('Given a window without environment support or without a workspace, when it renders, then there is no selector and the panel is empty', () => {
    render(<MainWindow banner={null} workspaceId="w1" />);
    expect(screen.queryByRole('group', { name: 'Environment' })).toBeNull();
    cleanup();
    render(<MainWindow banner={null} environments={{ api: new Fake() }} />);
    expect(screen.queryByRole('group', { name: 'Environment' })).toBeNull();
  });
});

describe('use environments hook', () => {
  it('Given an active saved request whose collection has a pin, when the hook loads, then the pinned environment is the effective one and unpinning shows the selected one', async () => {
    const api = new Fake();
    api.add('A', 'red');
    api.add('B', 'green');
    api.pins.set('r1', { environmentId: 'e2', isDefault: true });
    const initialProps: { element: string | undefined } = { element: 'r1' };
    const { result, rerender } = renderHook(({ element }) => useEnvironments({ api }, 'w1', element), { initialProps });
    await waitFor(() => {
      expect(result.current.frame['data-environment-color']).toBe('#188038');
    });
    expect(result.current.selectedId).toBeUndefined();
    expect(result.current.environments).toHaveLength(2);
    api.pins.delete('r1');
    act(() => {
      result.current.onPinChanged();
    });
    await waitFor(() => {
      expect(result.current.frame['data-environment-color']).toBe('none');
    });
    rerender({ element: undefined });
    expect(result.current.commands.globals?.pressed).toBe(false);
  });
});

describe('collection variables', () => {
  it('Given a collection, when its Variables tab is shown, then its table and pinned environment are edited and the window is told of a pin', async () => {
    const api = new Fake();
    api.add('Staging');
    api.add('Prod');
    api.collection = [row('v', '1', '2')];
    const changed = vi.fn();
    render(
      <PinChanged.Provider value={changed}>
        <CollectionVariables api={api} workspaceId="w1" collectionId="c1" />
      </PinChanged.Provider>,
    );
    expect(screen.getByText('Loading variables.')).toBeTruthy();
    const select = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Pinned environment' });
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['None', 'Staging', 'Prod']);
    const check = screen.getByRole<HTMLInputElement>('checkbox', { name: /by default/ });
    expect(check.disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'e2' } });
    await waitFor(() => {
      expect(api.pins.get('c1')).toEqual({ environmentId: 'e2', isDefault: false });
    });
    expect(changed).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(check.disabled).toBe(false);
    });
    fireEvent.click(check);
    await waitFor(() => {
      expect(api.pins.get('c1')).toEqual({ environmentId: 'e2', isDefault: true });
    });
    fireEvent.change(select, { target: { value: '' } });
    await waitFor(() => {
      expect(api.pins.has('c1')).toBe(false);
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Current value v' }), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.collection[0]?.currentValue).toBe('5');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Persist all' }));
    await waitFor(() => {
      expect(api.collection[0]?.initialValue).toBe('5');
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Current value v' }), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.collection[0]?.currentValue).toBe('6');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }));
    await waitFor(() => {
      expect(api.collection[0]?.currentValue).toBe('5');
    });
  });

  it('Given a refused save, when the collection table is saved, then the reason shows and the table keeps its edits', async () => {
    const api = new Fake();
    render(<CollectionVariables api={api} workspaceId="w1" collectionId="c1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add variable' }));
    api.refuse = 'NO_SCOPE';
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toBe('There is nowhere to store these variables.');
  });

  it('Given an api that cannot give or change the table or the pin, when the tab is used, then nothing changes and the window is not told', async () => {
    const api = new Fake();
    api.add('Staging');
    api.collection = [row('v', '1')];
    const changed = vi.fn();
    render(
      <PinChanged.Provider value={changed}>
        <CollectionVariables api={api} workspaceId="w1" collectionId="c1" />
      </PinChanged.Provider>,
    );
    const select = await screen.findByRole<HTMLSelectElement>('combobox', { name: 'Pinned environment' });
    api.pin = () => Promise.resolve({ ok: false });
    const table = vi.fn((): Promise<TableOutcome> => Promise.resolve({ ok: false, problem: 'NO_SCOPE' }));
    api.table = table;
    fireEvent.change(select, { target: { value: 'e1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Persist all' }));
    await waitFor(() => {
      expect(table).toHaveBeenCalledOnce();
    });
    expect(changed).not.toHaveBeenCalled();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Current value v' }).value).toBe('1');
  });

  it('Given a table that cannot be read, when the tab is shown, then it keeps saying the variables are loading', async () => {
    const api = new Fake();
    api.table = () => Promise.resolve({ ok: false, problem: 'NO_SCOPE' });
    render(<CollectionVariables api={api} workspaceId="w1" collectionId="c1" />);
    await waitFor(() => {
      expect(api.calls).toContain('pinOf');
    });
    expect(screen.getByText('Loading variables.')).toBeTruthy();
  });

  it('Given a tab that is closed before the answers arrive, when they arrive, then they are dropped', async () => {
    const api = new Fake();
    api.add('Staging');
    const { unmount } = render(<CollectionVariables api={api} workspaceId="w1" collectionId="c1" />);
    unmount();
    await act(async () => {
      await Promise.resolve();
    });
    expect(api.calls).toEqual(['table collection get', 'list', 'pinOf']);
  });

  it('Given a window that does not listen for pins, when a pin is set, then it is stored and nothing else happens', async () => {
    const api = new Fake();
    api.add('Staging');
    render(<CollectionVariables api={api} workspaceId="w1" collectionId="c1" />);
    fireEvent.change(await screen.findByRole('combobox', { name: 'Pinned environment' }), { target: { value: 'e1' } });
    await waitFor(() => {
      expect(api.pins.get('c1')).toEqual({ environmentId: 'e1', isDefault: false });
    });
  });
});

describe('environment views', () => {
  const staging: EnvironmentView = {
    id: 'e1',
    workspaceId: 'w1',
    name: 'Staging',
    color: 'green',
    protected: false,
    variables: [],
  };

  it('Given a pin on the open collection, when the selector is shown, then it says the environment is pinned', () => {
    render(
      <EnvironmentSelector
        environments={[staging]}
        effectiveId="e1"
        pin={{ environmentId: 'e1', isDefault: true }}
        onSelect={() => undefined}
        onQuickLook={() => undefined}
      />,
    );
    expect(screen.getByText('(pinned)')).toBeTruthy();
  });

  it('Given no environments, when the panel is shown, then it says so; an environment can be made active from it', () => {
    const props = {
      activeId: undefined,
      problem: undefined,
      onCreate: () => undefined,
      onEdit: () => undefined,
      onDuplicate: () => undefined,
      onDelete: () => undefined,
    };
    const onActivate = vi.fn();
    const { rerender } = render(<EnvironmentsPane {...props} environments={[]} onActivate={onActivate} />);
    expect(screen.getByText('No environments yet.')).toBeTruthy();
    rerender(<EnvironmentsPane {...props} environments={[staging]} onActivate={onActivate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Staging' }));
    expect(onActivate).toHaveBeenCalledWith('e1');
  });
});

describe('environments that fail or go away', () => {
  it('Given a selected environment, when it is deleted, then nothing is selected; deleting another one that is refused shows the reason', async () => {
    const api = new Fake();
    api.add('Staging', 'green');
    api.add('Prod', 'red');
    render(<MainWindow banner={null} workspaceId="w1" environments={{ api }} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Environments' }));
    const panel = await screen.findByRole('region', { name: 'Environments' });
    fireEvent.click(await within(panel).findByRole('button', { name: 'Staging' }));
    const group = screen.getByRole('group', { name: 'Environment' });
    expect(within(group).getByRole('button', { name: /Staging/ })).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete Staging' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Confirm delete Staging' }));
    await waitFor(() => {
      expect(within(group).getByRole('button', { name: /No environment/ })).toBeTruthy();
    });
    api.refuse = 'NOT_FOUND';
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete Prod' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Confirm delete Prod' }));
    expect((await within(panel).findByRole('alert')).textContent).toBe('This environment no longer exists.');
    expect(within(panel).getByRole('button', { name: 'Edit Prod' })).toBeTruthy();
  });

  it('Given variables of an active environment, when one is edited in the quick look, then the others are saved as they were', async () => {
    const api = new Fake();
    api.add('Two', 'none', [row('a', '1'), row('b', '2')]);
    render(<MainWindow banner={null} workspaceId="w1" environments={{ api }} />);
    const group = await screen.findByRole('group', { name: 'Environment' });
    fireEvent.click(within(group).getByRole('button', { name: /No environment/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Two' }));
    fireEvent.click(within(group).getByRole('button', { name: 'Quick look' }));
    const look = await screen.findByRole('dialog', { name: 'Environment quick look' });
    const field = within(look).getByRole('textbox', { name: 'Environment Two a' });
    fireEvent.change(field, { target: { value: '9' } });
    fireEvent.blur(field);
    await waitFor(() => {
      expect(api.environments[0]?.variables.map((r) => r.currentValue)).toEqual(['9', '2']);
    });
  });

  it('Given globals that cannot be read or saved, when they are opened and used, then the table stays as it was and the reason shows', async () => {
    const api = new Fake();
    const table = vi.fn((): Promise<TableOutcome> => Promise.resolve({ ok: false, problem: 'NO_SCOPE' }));
    api.table = table;
    render(<MainWindow banner={null} workspaceId="w1" environments={{ api }} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tools' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Globals' }));
    const dialog = await screen.findByRole('dialog', { name: 'Globals' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Persist all' }));
    await waitFor(() => {
      expect(table).toHaveBeenCalledWith({ scope: 'global', workspaceId: 'w1' }, 'persistAll');
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add variable' }));
    api.refuse = 'NAME_INVALID';
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('cannot be empty');
  });

  it('Given a window that closes before the lists arrive, when they arrive, then they are dropped', async () => {
    const api = new Fake();
    api.add('A');
    const { unmount } = renderHook(() => useEnvironments({ api }, 'w1', 'r1'));
    unmount();
    await act(async () => {
      await Promise.resolve();
    });
    expect(api.calls).toEqual(['list', 'pinOf']);
  });

  it('Given no support or no workspace, when the hook is used, then it is inert and a pin change is ignored', () => {
    const { result } = renderHook(() => useEnvironments(undefined, undefined, undefined));
    result.current.onPinChanged();
    expect(result.current.selector).toBeNull();
    expect(result.current.commands).toEqual({});
  });
});
