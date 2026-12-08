// @vitest-environment jsdom
import { createTranslator, EN_CATALOGUE } from '@api-client/i18n';
import { SETTING_DEFINITIONS, SHORTCUT_COMMANDS, SHORTCUT_PREFIX } from '@api-client/settings';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppSettingsApi, SettingValues } from './api.js';
import { settingsLabels } from './copy.js';
import { settingsIndex, settingsTextOf } from './settings-search.js';
import { SettingsWindow } from './settings-window.js';

afterEach(cleanup);

const t = createTranslator(EN_CATALOGUE);

describe('the settings index of the interface', () => {
  const index = settingsIndex(t);

  it('Given every option of the schema, when its words are read, then every label, hint and choice shown to the user is indexed', () => {
    const labels = settingsLabels(t);
    for (const definition of SETTING_DEFINITIONS.filter((entry) => entry.tab !== 'state')) {
      const haystack = index.haystackOf(definition.key) ?? '';
      expect(haystack, definition.key).not.toBe('');
      const label = labels[definition.key];
      if (label === undefined) continue;
      expect(haystack).toContain(label.label.toLowerCase());
      if (label.hint !== undefined) expect(haystack).toContain(label.hint.toLowerCase());
      for (const choice of Object.values(label.choices ?? {})) expect(haystack).toContain(choice.toLowerCase());
    }
  });

  it('Given every option that has no label of its own, when checked, then it is a shortcut and is indexed by the name of its command', () => {
    const labels = settingsLabels(t);
    const without = SETTING_DEFINITIONS.filter((entry) => entry.tab !== 'state' && labels[entry.key] === undefined).map(
      (entry) => entry.key,
    );
    expect(without.every((key) => key === 'shortcuts.enabled' || key.startsWith(SHORTCUT_PREFIX))).toBe(true);
    for (const command of SHORTCUT_COMMANDS) {
      expect(index.haystackOf(`${SHORTCUT_PREFIX}${command.id}`)).toContain(command.label.toLowerCase());
    }
    expect(index.haystackOf('shortcuts.enabled')).toContain('keyboard shortcuts are on');
  });

  it('Given an option or a shortcut row that nothing describes, when its words are read, then the key itself is the label', () => {
    const unknown = (key: string): (typeof SETTING_DEFINITIONS)[0] =>
      ({ ...SETTING_DEFINITIONS[0], key }) as (typeof SETTING_DEFINITIONS)[0];
    expect(settingsTextOf(t)(unknown(`${SHORTCUT_PREFIX}nothing`)).label).toBe(`${SHORTCUT_PREFIX}nothing`);
    expect(settingsTextOf(t)(unknown('no.such.option'))).toMatchObject({
      label: 'no.such.option',
      hint: '',
      choices: [],
    });
  });

  it('Given a key the labels do not know, when indexed, then the key itself is the label', () => {
    expect(settingsIndex((key) => key).haystackOf('request.verifyTls')).toContain('request.verifytls');
  });
});

function api(): AppSettingsApi {
  const values: SettingValues = {};
  return {
    load: () => Promise.resolve({ definitions: SETTING_DEFINITIONS, values }),
    update: () => Promise.resolve({ ok: true, values }),
    reset: () => Promise.resolve(values),
    about: () =>
      Promise.resolve({ version: '1.0.0', build: 'b', databasePath: '/db', logsFolder: '/logs', notices: [] }),
    openLogs: () => Promise.resolve(true),
    defaultWorkingDirectory: () => Promise.resolve('/docs'),
    chooseWorkingDirectory: () => Promise.resolve(undefined),
    embeddedFiles: () => Promise.resolve([]),
    renameEmbedded: () => Promise.resolve({ ok: true, files: [] }),
    removeEmbedded: () => Promise.resolve([]),
  };
}

const tabNames = (): (string | null)[] =>
  within(screen.getByRole('tablist', { name: 'Settings sections' }))
    .queryAllByRole('tab')
    .map((tab) => tab.textContent);

describe('the search box of the settings window', () => {
  const open = (): void => {
    render(<SettingsWindow api={api()} onClose={vi.fn()} />);
  };

  it('Given the search box, when a word of an option is typed, then the tabs and the options are filtered and the matching tab opens', async () => {
    open();
    await screen.findByRole('checkbox', { name: 'SSL certificate verification' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search settings' }), {
      target: { value: 'anonymous usage' },
    });
    expect(tabNames()).toEqual(['General']);
    expect(screen.queryByRole('checkbox', { name: 'SSL certificate verification' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Send anonymous usage data' })).toBeTruthy();
  });

  it('Given a word that only another tab has, when it is typed, then the window jumps to that tab', async () => {
    open();
    await screen.findByRole('checkbox', { name: 'SSL certificate verification' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search settings' }), { target: { value: 'dark' } });
    expect(tabNames()).toEqual(['Themes']);
    expect(screen.getByRole('tab', { name: 'Themes' }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByRole('combobox', { name: /dark theme/i })).toBeTruthy();
  });

  it('Given the name of a command, when it is typed, then the Shortcuts tab opens with only that command', async () => {
    open();
    await screen.findByRole('checkbox', { name: 'SSL certificate verification' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search settings' }), { target: { value: 'zoom in' } });
    expect(tabNames()).toEqual(['Shortcuts']);
    expect(await screen.findByTestId('shortcut-zoomIn')).toBeTruthy();
    expect(screen.queryByTestId('shortcut-zoomOut')).toBeNull();
  });

  it('Given the title of a tab with no option, when it is typed, then that tab opens', async () => {
    open();
    await screen.findByRole('checkbox', { name: 'SSL certificate verification' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search settings' }), { target: { value: 'about' } });
    expect(tabNames()).toEqual(['About']);
    expect(screen.getByRole('tab', { name: 'About' }).getAttribute('aria-selected')).toBe('true');
  });

  it('Given a word nothing has, when it is typed, then no tab is listed and the window says so; clearing the box brings everything back', async () => {
    open();
    await screen.findByRole('checkbox', { name: 'SSL certificate verification' });
    const box = screen.getByRole('searchbox', { name: 'Search settings' });
    fireEvent.change(box, { target: { value: 'zzzz' } });
    expect(tabNames()).toEqual([]);
    expect(screen.getByRole('status').textContent).toBe('No setting matches the search.');
    fireEvent.change(box, { target: { value: '' } });
    expect(tabNames()).toHaveLength(9);
    expect(await screen.findByRole('checkbox', { name: 'SSL certificate verification' })).toBeTruthy();
  });

  it('Given a search that the open tab still matches, when it is typed, then the window stays on that tab', async () => {
    open();
    await screen.findByRole('checkbox', { name: 'SSL certificate verification' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search settings' }), { target: { value: 'verification' } });
    expect(screen.getByRole('tab', { name: 'General' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('checkbox', { name: 'SSL certificate verification' })).toBeTruthy();
  });
});
