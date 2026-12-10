import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { SqliteSettingsRepository, settingsMigrations } from './adapters/index.js';
import {
  InvalidSettingError,
  SETTING_DEFINITIONS,
  SettingsService,
  defaults,
  definitionOf,
  problemWith,
  validateSetting,
  type SettingChange,
  type SettingProblem,
} from './index.js';

function problem(action: () => unknown): SettingProblem {
  try {
    action();
  } catch (error) {
    if (error instanceof InvalidSettingError) return error.problem;
  }
  throw new Error('An InvalidSettingError was expected.');
}

async function setup(): Promise<{
  readonly service: SettingsService;
  readonly db: Awaited<ReturnType<typeof createTestDatabase>>;
}> {
  const db = await createTestDatabase([...profileMigrations, ...settingsMigrations]);
  for (const id of ['a', 'b']) {
    db.connection
      .prepare(
        "INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, 'x', 1, '2026-01-01T00:00:00.000Z')",
      )
      .run(id);
  }
  return { service: new SettingsService(new SqliteSettingsRepository(db.connection)), db };
}

describe('the schema', () => {
  it('Given the definitions, when listed, then every key is unique and every default is valid for its own kind', () => {
    const keys = SETTING_DEFINITIONS.map((definition) => definition.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const definition of SETTING_DEFINITIONS) {
      expect(problemWith(definition, definition.default)).toBeUndefined();
    }
  });

  it('Given the options of FR-APP-07-1 to FR-APP-07-6, when read, then each has its documented default', () => {
    expect(defaults()).toMatchObject({
      'request.httpVersion': 'auto',
      'request.timeoutMs': 0,
      'request.verifyTls': true,
      'request.tlsKeyLog': false,
      'request.useCookies': true,
      'request.cookiesPerWorkspace': false,
      'headers.noCache': true,
      'headers.followRedirects': true,
      'ui.askBeforeClosingUnsaved': true,
      'editor.fontSize': 12,
      'editor.indentType': 'space',
      'application.language': 'en',
      'application.autosave': false,
      'application.telemetry': false,
      'application.checkForUpdates': true,
      'update.autoDownload': true,
    });
  });

  it('Given the Themes tab, when read, then the sync is on with the plain light and dark themes and a theme can be fixed', () => {
    expect(defaults()).toMatchObject({
      'theme.sync': true,
      'theme.light': 'light',
      'theme.dark': 'dark',
      'theme.fixed': 'light',
    });
    expect(SETTING_DEFINITIONS.filter((definition) => definition.tab === 'themes')).toHaveLength(4);
    expect(definitionOf('theme.fixed')?.kind).toEqual({
      kind: 'choice',
      options: ['light', 'light-contrast', 'dark', 'dark-contrast'],
    });
    expect(problemWith(definitionOf('theme.dark') as never, 'light')).toBeDefined();
  });

  it('Given the Proxy tab, when read, then the system proxy and the variables are on, the custom proxy is off and its values are checked', () => {
    expect(defaults()).toMatchObject({
      'proxy.useSystem': true,
      'proxy.useEnvironment': true,
      'proxy.customEnabled': false,
      'proxy.forHttp': true,
      'proxy.forHttps': true,
      'proxy.type': 'http',
      'proxy.host': '',
      'proxy.port': 8080,
      'proxy.authEnabled': false,
      'proxy.username': '',
      'proxy.bypass': '',
    });
    expect(SETTING_DEFINITIONS.filter((definition) => definition.tab === 'proxy')).toHaveLength(11);
    expect(definitionOf('proxy.type')?.kind).toEqual({ kind: 'choice', options: ['http', 'socks4', 'socks5'] });
    expect(problemWith(definitionOf('proxy.type') as never, 'https')).toBe('NOT_ALLOWED');
    expect(problemWith(definitionOf('proxy.port') as never, 0)).toBe('OUT_OF_RANGE');
    expect(problemWith(definitionOf('proxy.port') as never, 65_536)).toBe('OUT_OF_RANGE');
    expect(problemWith(definitionOf('proxy.port') as never, 65_535)).toBeUndefined();
    expect(problemWith(definitionOf('proxy.host') as never, 'h'.repeat(254))).toBe('TOO_LONG');
  });

  it('Given a key, when looked up, then its definition is found and an unknown key is not', () => {
    expect(definitionOf('editor.fontSize')?.kind).toEqual({ kind: 'integer', min: 8, max: 32 });
    expect(definitionOf('nope')).toBeUndefined();
  });
});

describe('validation', () => {
  it('Given values of each kind, when checked, then valid ones return and others are refused with the reason', () => {
    expect(validateSetting('request.verifyTls', false)).toBe(false);
    expect(validateSetting('request.httpVersion', 'http2')).toBe('http2');
    expect(validateSetting('editor.fontSize', 14)).toBe(14);
    expect(validateSetting('editor.fontFamily', 'Fira Code')).toBe('Fira Code');
    expect(problem(() => validateSetting('request.verifyTls', 'yes'))).toBe('WRONG_TYPE');
    expect(problem(() => validateSetting('request.httpVersion', 3))).toBe('WRONG_TYPE');
    expect(problem(() => validateSetting('request.httpVersion', 'http3'))).toBe('NOT_ALLOWED');
    expect(problem(() => validateSetting('editor.fontSize', '14'))).toBe('WRONG_TYPE');
    expect(problem(() => validateSetting('editor.fontSize', 1.5))).toBe('WRONG_TYPE');
    expect(problem(() => validateSetting('editor.fontSize', 100))).toBe('OUT_OF_RANGE');
    expect(problem(() => validateSetting('editor.fontFamily', 5))).toBe('WRONG_TYPE');
    expect(problem(() => validateSetting('editor.fontFamily', 'x'.repeat(201)))).toBe('TOO_LONG');
    expect(problem(() => validateSetting('nope', true))).toBe('UNKNOWN_SETTING');
  });
});

describe('settings of a profile', () => {
  it('Given a new profile, when its settings are read, then they are the defaults', async () => {
    const { service, db } = await setup();
    expect(service.get('a')).toEqual(defaults());
    db.dispose();
  });

  it('Given a changed option, when read back, then it is kept and the other options stay at their defaults', async () => {
    const { service, db } = await setup();
    const next = service.update('a', 'editor.fontSize', 18);
    expect(next['editor.fontSize']).toBe(18);
    expect(service.get('a')['editor.fontSize']).toBe(18);
    service.update('a', 'editor.fontSize', 20);
    expect(service.get('a')['editor.fontSize']).toBe(20);
    expect(service.get('a')['request.verifyTls']).toBe(true);
    db.dispose();
  });

  it('Given two profiles, when one changes an option, then the other keeps its own value', async () => {
    const { service, db } = await setup();
    service.update('a', 'application.autosave', true);
    expect(service.get('a')['application.autosave']).toBe(true);
    expect(service.get('b')['application.autosave']).toBe(false);
    db.dispose();
  });

  it('Given an invalid value, when it is saved, then it is refused and nothing is stored or announced', async () => {
    const { service, db } = await setup();
    const seen: SettingChange[] = [];
    service.subscribe((change) => seen.push(change));
    expect(problem(() => service.update('a', 'editor.fontSize', 999))).toBe('OUT_OF_RANGE');
    expect(service.get('a')['editor.fontSize']).toBe(12);
    expect(seen).toEqual([]);
    db.dispose();
  });

  it('Given stored values that are no longer valid or unknown, when read, then they are ignored', async () => {
    const { service, db } = await setup();
    const insert = db.connection.prepare("INSERT INTO app_setting (profile_id, key, value) VALUES ('a', ?, ?)");
    insert.run('editor.fontSize', '999');
    insert.run('request.verifyTls', 'not json');
    insert.run('removed.option', 'true');
    expect(service.get('a')).toEqual(defaults());
    db.dispose();
  });
});

describe('reset and change events', () => {
  it('Given changes in the General and Update tabs, when General is reset, then only the General options return to their defaults', async () => {
    const { service, db } = await setup();
    service.update('a', 'editor.fontSize', 18);
    service.update('a', 'request.useCookies', false);
    service.update('a', 'update.autoDownload', false);
    const after = service.resetTab('a', 'general');
    expect(after['editor.fontSize']).toBe(12);
    expect(after['request.useCookies']).toBe(true);
    expect(after['update.autoDownload']).toBe(false);
    expect(service.resetTab('a', 'update')['update.autoDownload']).toBe(true);
    db.dispose();
  });

  it('Given subscribers, when an option changes, then each gets the change until it stops listening', async () => {
    const { service, db } = await setup();
    const first: SettingChange[] = [];
    const second: SettingChange[] = [];
    const stop = service.subscribe((change) => first.push(change));
    service.subscribe((change) => second.push(change));
    service.update('a', 'editor.lineWrap', false);
    stop();
    service.update('a', 'editor.lineWrap', true);
    expect(first).toEqual([{ profileId: 'a', key: 'editor.lineWrap', value: false }]);
    expect(second).toHaveLength(2);
    db.dispose();
  });

  it('Given a reset, when it runs, then every option of the tab is announced with its default', async () => {
    const { service, db } = await setup();
    const seen: SettingChange[] = [];
    service.subscribe((change) => seen.push(change));
    service.resetTab('a', 'update');
    expect(seen).toEqual([{ profileId: 'a', key: 'update.autoDownload', value: true }]);
    db.dispose();
  });
});
