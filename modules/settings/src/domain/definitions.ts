import { SHORTCUT_COMMANDS, SHORTCUT_PREFIX } from './shortcuts.js';

/** The tabs of the settings window that hold options stored in the profile. */
export type SettingsTab = 'general' | 'themes' | 'certificates' | 'proxy' | 'update' | 'shortcuts' | 'state';

export type SettingValue = boolean | number | string;

export type SettingKind =
  | { readonly kind: 'boolean' }
  | { readonly kind: 'choice'; readonly options: readonly string[] }
  | { readonly kind: 'integer'; readonly min: number; readonly max: number }
  | { readonly kind: 'text'; readonly maxLength: number };

export interface SettingDefinition {
  readonly key: string;
  readonly tab: SettingsTab;
  /** The group of the tab the option is shown under. */
  readonly section: string;
  readonly kind: SettingKind;
  readonly default: SettingValue;
}

const toggle = (key: string, tab: SettingsTab, section: string, value: boolean): SettingDefinition => ({
  key,
  tab,
  section,
  kind: { kind: 'boolean' },
  default: value,
});

const choice = (key: string, section: string, options: readonly string[], value: string): SettingDefinition => ({
  key,
  tab: 'general',
  section,
  kind: { kind: 'choice', options },
  default: value,
});

const integer = (key: string, section: string, min: number, max: number, value: number): SettingDefinition => ({
  key,
  tab: 'general',
  section,
  kind: { kind: 'integer', min, max },
  default: value,
});

const text = (key: string, section: string, maxLength: number, value: string): SettingDefinition => ({
  key,
  tab: 'general',
  section,
  kind: { kind: 'text', maxLength },
  default: value,
});

/** An option of the Proxy tab: the key names the option, the section the group it is shown under. */
const proxyOption = (definition: SettingDefinition): SettingDefinition => ({ ...definition, tab: 'proxy' });

/** An option the application remembers for a feature (not shown in the settings window): the tab is `state`. */
const remembered = (definition: SettingDefinition): SettingDefinition => ({ ...definition, tab: 'state' });

/** A theme option: the names are the themes of the interface (`ui/` THEMES), not a setting of this module. */
const themeChoice = (key: string, options: readonly string[], value: string): SettingDefinition => ({
  key,
  tab: 'themes',
  section: 'theme',
  kind: { kind: 'choice', options },
  default: value,
});

/**
 * Every option of the settings window with its default (BR FR-APP-07-1 to FR-APP-07-6, FR-APP-07-8 to FR-APP-07-10). The keys are
 * stable: they are stored with the profile and read by the features the options control.
 */
export const SETTING_DEFINITIONS: readonly SettingDefinition[] = [
  choice('request.httpVersion', 'request', ['auto', 'http1', 'http2'], 'auto'),
  integer('request.timeoutMs', 'request', 0, 3_600_000, 0),
  integer('request.maxResponseMb', 'request', 0, 4096, 50),
  toggle('request.verifyTls', 'general', 'request', true),
  toggle('request.tlsKeyLog', 'general', 'request', false),
  toggle('request.useCookies', 'general', 'request', true),
  toggle('request.cookiesPerWorkspace', 'general', 'request', false),
  choice('request.responseFormat', 'request', ['auto', 'json'], 'auto'),
  toggle('request.languageDetection', 'general', 'request', true),
  text('workingDirectory.path', 'workingDirectory', 1024, ''),
  toggle('workingDirectory.readOutside', 'general', 'workingDirectory', false),
  toggle('headers.noCache', 'general', 'headers', true),
  toggle('headers.clientToken', 'general', 'headers', true),
  toggle('headers.retainOnLinks', 'general', 'headers', false),
  toggle('headers.followRedirects', 'general', 'headers', true),
  toggle('ui.openInNewTab', 'general', 'ui', false),
  toggle('ui.askBeforeClosingUnsaved', 'general', 'ui', true),
  toggle('ui.tabIcons', 'general', 'ui', true),
  toggle('ui.twoPane', 'general', 'ui', false),
  toggle('ui.variableAutocomplete', 'general', 'ui', true),
  choice('ui.documentationEditor', 'ui', ['markdown', 'rich'], 'markdown'),
  text('editor.fontFamily', 'editor', 200, 'Menlo, Consolas, monospace'),
  integer('editor.fontSize', 'editor', 8, 32, 12),
  integer('editor.indentCount', 'editor', 1, 8, 2),
  choice('editor.indentType', 'editor', ['space', 'tab'], 'space'),
  toggle('editor.autoCloseBrackets', 'general', 'editor', true),
  toggle('editor.autoCloseQuotes', 'general', 'editor', true),
  toggle('editor.lineWrap', 'general', 'editor', true),
  toggle('editor.lineNumbers', 'general', 'editor', true),
  text('application.language', 'application', 35, 'en'),
  toggle('application.autosave', 'general', 'application', false),
  toggle('application.telemetry', 'general', 'application', false),
  toggle('application.notificationBadge', 'general', 'application', true),
  toggle('application.checkForUpdates', 'general', 'application', true),
  toggle('application.hardwareAcceleration', 'general', 'application', true),
  toggle('certificates.caEnabled', 'certificates', 'ca', false),
  {
    key: 'certificates.caPath',
    tab: 'certificates',
    section: 'ca',
    kind: { kind: 'text', maxLength: 1024 },
    default: '',
  },
  toggle('proxy.useSystem', 'proxy', 'system', true),
  toggle('proxy.useEnvironment', 'proxy', 'system', true),
  toggle('proxy.customEnabled', 'proxy', 'custom', false),
  toggle('proxy.forHttp', 'proxy', 'custom', true),
  toggle('proxy.forHttps', 'proxy', 'custom', true),
  proxyOption(choice('proxy.type', 'custom', ['http', 'socks4', 'socks5'], 'http')),
  proxyOption(text('proxy.host', 'custom', 253, '')),
  proxyOption(integer('proxy.port', 'custom', 1, 65_535, 8080)),
  toggle('proxy.authEnabled', 'proxy', 'auth', false),
  proxyOption(text('proxy.username', 'auth', 256, '')),
  proxyOption(text('proxy.bypass', 'bypass', 2048, '')),
  toggle('theme.sync', 'themes', 'theme', true),
  themeChoice('theme.light', ['light', 'light-contrast'], 'light'),
  themeChoice('theme.dark', ['dark', 'dark-contrast'], 'dark'),
  themeChoice('theme.fixed', ['light', 'light-contrast', 'dark', 'dark-contrast'], 'light'),
  toggle('update.autoDownload', 'update', 'update', true),
  toggle('coach.search', 'state', 'coach', false),
  remembered(text('snippet.target', 'snippet', 60, 'curl:cURL')),
  remembered(choice('snippet.indentType', 'snippet', ['space', 'tab'], 'space')),
  remembered(integer('snippet.indentCount', 'snippet', 1, 8, 2)),
  toggle('snippet.trimBody', 'state', 'snippet', true),
  toggle('snippet.followRedirects', 'state', 'snippet', true),
  remembered(integer('snippet.timeoutMs', 'snippet', 0, 3_600_000, 0)),
  toggle('snippet.includeCookies', 'state', 'snippet', true),
  toggle('shortcuts.enabled', 'shortcuts', 'global', true),
  ...SHORTCUT_COMMANDS.map((command): SettingDefinition => ({
    key: `${SHORTCUT_PREFIX}${command.id}`,
    tab: 'shortcuts',
    section: 'bindings',
    kind: { kind: 'text', maxLength: 40 },
    default: '',
  })),
];

const BY_KEY = new Map(SETTING_DEFINITIONS.map((definition) => [definition.key, definition]));

export function definitionOf(key: string): SettingDefinition | undefined {
  return BY_KEY.get(key);
}

/** The values of every option, defaults included. */
export type SettingsSnapshot = Readonly<Record<string, SettingValue>>;

export function defaults(): Record<string, SettingValue> {
  return Object.fromEntries(SETTING_DEFINITIONS.map((definition) => [definition.key, definition.default]));
}
