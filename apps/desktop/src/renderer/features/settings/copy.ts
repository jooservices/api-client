export type TabId =
  'general' | 'themes' | 'shortcuts' | 'data' | 'addons' | 'certificates' | 'proxy' | 'update' | 'about';

export interface TabCopy {
  readonly id: TabId;
  readonly title: string;
}

export type Translate = (key: string) => string;

/** The tabs of the settings window in display order. */
export function settingsTabs(t: Translate): readonly TabCopy[] {
  return [
    { id: 'general', title: t('appSettings.tab.general') },
    { id: 'themes', title: t('appSettings.tab.themes') },
    { id: 'shortcuts', title: t('appSettings.tab.shortcuts') },
    { id: 'data', title: t('appSettings.tab.data') },
    { id: 'addons', title: t('appSettings.tab.addons') },
    { id: 'certificates', title: t('appSettings.tab.certificates') },
    { id: 'proxy', title: t('appSettings.tab.proxy') },
    { id: 'update', title: t('appSettings.tab.update') },
    { id: 'about', title: t('appSettings.tab.about') },
  ];
}

/** Localized section headings shown in OptionsTab fieldsets. */
export function settingsSections(t: Translate): Readonly<Record<string, string>> {
  return {
    request: t('appSettings.section.request'),
    workingDirectory: t('appSettings.section.workingDirectory'),
    headers: t('appSettings.section.headers'),
    ui: t('appSettings.section.ui'),
    editor: t('appSettings.section.editor'),
    application: t('appSettings.section.application'),
    update: t('appSettings.section.update'),
    theme: t('appSettings.section.theme'),
    ca: t('appSettings.section.ca'),
    system: t('appSettings.section.system'),
    custom: t('appSettings.section.custom'),
    auth: t('appSettings.section.auth'),
    bypass: t('appSettings.section.bypass'),
  };
}

export interface Label {
  readonly label: string;
  readonly hint?: string;
  /** The text of each choice of a choice option. */
  readonly choices?: Readonly<Record<string, string>>;
}

function requestLabels(t: Translate): Readonly<Record<string, Label>> {
  return {
    'request.httpVersion': {
      label: t('appSettings.option.request.httpVersion'),
      choices: {
        auto: t('common.auto'),
        http1: t('appSettings.choice.http1'),
        http2: t('appSettings.choice.http2'),
      },
    },
    'request.timeoutMs': {
      label: t('appSettings.option.request.timeoutMs'),
      hint: t('appSettings.option.request.timeoutMsHint'),
    },
    'request.maxResponseMb': {
      label: t('appSettings.option.request.maxResponseMb'),
      hint: t('appSettings.option.request.maxResponseMbHint'),
    },
    'request.verifyTls': { label: t('appSettings.option.request.verifyTls') },
    'request.tlsKeyLog': {
      label: t('appSettings.option.request.tlsKeyLog'),
      hint: t('appSettings.option.request.tlsKeyLogHint'),
    },
    'request.useCookies': { label: t('appSettings.option.request.useCookies') },
    'request.cookiesPerWorkspace': {
      label: t('appSettings.option.request.cookiesPerWorkspace'),
      hint: t('appSettings.option.request.cookiesPerWorkspaceHint'),
    },
    'certificates.caEnabled': {
      label: t('appSettings.option.certificates.caEnabled'),
      hint: t('appSettings.option.certificates.caEnabledHint'),
    },
    'certificates.caPath': {
      label: t('appSettings.option.certificates.caPath'),
      hint: t('appSettings.option.certificates.caPathHint'),
    },
    'request.responseFormat': {
      label: t('appSettings.option.request.responseFormat'),
      choices: { auto: t('common.auto'), json: t('appSettings.choice.forceJson') },
    },
    'request.languageDetection': { label: t('appSettings.option.request.languageDetection') },
    'workingDirectory.path': { label: t('appSettings.option.workingDirectory.path') },
    'workingDirectory.readOutside': { label: t('appSettings.option.workingDirectory.readOutside') },
    'headers.noCache': { label: t('appSettings.option.headers.noCache') },
    'headers.clientToken': { label: t('appSettings.option.headers.clientToken') },
    'headers.retainOnLinks': { label: t('appSettings.option.headers.retainOnLinks') },
    'headers.followRedirects': { label: t('appSettings.option.headers.followRedirects') },
  };
}

function proxyLabels(t: Translate): Readonly<Record<string, Label>> {
  return {
    'proxy.useSystem': { label: t('appSettings.option.proxy.useSystem') },
    'proxy.useEnvironment': {
      label: t('appSettings.option.proxy.useEnvironment'),
      hint: t('appSettings.option.proxy.useEnvironmentHint'),
    },
    'proxy.customEnabled': {
      label: t('appSettings.option.proxy.customEnabled'),
      hint: t('appSettings.option.proxy.customEnabledHint'),
    },
    'proxy.forHttp': { label: t('appSettings.option.proxy.forHttp') },
    'proxy.forHttps': { label: t('appSettings.option.proxy.forHttps') },
    'proxy.type': {
      label: t('appSettings.option.proxy.type'),
      choices: { http: 'HTTP', socks4: t('appSettings.choice.socks4'), socks5: t('appSettings.choice.socks5') },
    },
    'proxy.host': { label: t('appSettings.option.proxy.host'), hint: t('appSettings.option.proxy.hostHint') },
    'proxy.port': { label: t('appSettings.option.proxy.port') },
    'proxy.authEnabled': { label: t('appSettings.option.proxy.authEnabled') },
    'proxy.username': { label: t('appSettings.option.proxy.username') },
    'proxy.bypass': { label: t('appSettings.option.proxy.bypass'), hint: t('appSettings.option.proxy.bypassHint') },
  };
}

function interfaceLabels(t: Translate): Readonly<Record<string, Label>> {
  return {
    'ui.openInNewTab': { label: t('appSettings.option.ui.openInNewTab') },
    'ui.askBeforeClosingUnsaved': { label: t('appSettings.option.ui.askBeforeClosingUnsaved') },
    'ui.tabIcons': { label: t('appSettings.option.ui.tabIcons') },
    'ui.twoPane': {
      label: t('appSettings.option.ui.twoPane'),
      hint: t('appSettings.option.ui.twoPaneHint'),
    },
    'ui.variableAutocomplete': { label: t('appSettings.option.ui.variableAutocomplete') },
    'ui.documentationEditor': {
      label: t('appSettings.option.ui.documentationEditor'),
      choices: { markdown: t('appSettings.choice.markdown'), rich: t('appSettings.choice.richText') },
    },
    'editor.fontFamily': {
      label: t('appSettings.option.editor.fontFamily'),
      hint: t('appSettings.option.editor.fontFamilyHint'),
    },
    'editor.fontSize': { label: t('appSettings.option.editor.fontSize') },
    'editor.indentCount': { label: t('appSettings.option.editor.indentCount') },
    'editor.indentType': {
      label: t('appSettings.option.editor.indentType'),
      choices: { space: t('appSettings.choice.space'), tab: t('appSettings.choice.tab') },
    },
    'editor.autoCloseBrackets': { label: t('appSettings.option.editor.autoCloseBrackets') },
    'editor.autoCloseQuotes': { label: t('appSettings.option.editor.autoCloseQuotes') },
    'editor.lineWrap': { label: t('appSettings.option.editor.lineWrap') },
    'editor.lineNumbers': { label: t('appSettings.option.editor.lineNumbers') },
  };
}

function appLabels(t: Translate): Readonly<Record<string, Label>> {
  return {
    'application.language': {
      label: t('appSettings.option.application.language'),
      hint: t('appSettings.option.application.languageHint'),
    },
    'application.autosave': { label: t('appSettings.option.application.autosave') },
    'application.telemetry': {
      label: t('appSettings.option.application.telemetry'),
      hint: t('appSettings.option.application.telemetryHint'),
    },
    'application.notificationBadge': { label: t('appSettings.option.application.notificationBadge') },
    'application.checkForUpdates': { label: t('appSettings.option.application.checkForUpdates') },
    'application.hardwareAcceleration': { label: t('appSettings.option.application.hardwareAcceleration') },
    'update.autoDownload': { label: t('appSettings.option.update.autoDownload') },
  };
}

function themeLabels(t: Translate): Readonly<Record<string, Label>> {
  const themes = {
    light: t('appSettings.choice.theme.light'),
    'light-contrast': t('appSettings.choice.theme.light-contrast'),
    dark: t('appSettings.choice.theme.dark'),
    'dark-contrast': t('appSettings.choice.theme.dark-contrast'),
  };
  return {
    'theme.sync': { label: t('appSettings.option.theme.sync') },
    'theme.light': { label: t('appSettings.option.theme.light'), choices: themes },
    'theme.dark': { label: t('appSettings.option.theme.dark'), choices: themes },
    'theme.fixed': { label: t('appSettings.option.theme.fixed'), choices: themes },
  };
}

/** Labels, hints and choice captions for typed settings. */
export function settingsLabels(t: Translate): Readonly<Record<string, Label>> {
  return { ...requestLabels(t), ...proxyLabels(t), ...interfaceLabels(t), ...appLabels(t), ...themeLabels(t) };
}

export interface AddonCopy {
  readonly name: string;
  readonly how: string;
}

/** Descriptions shown in the Add-ons tab. */
export function settingsAddons(t: Translate): readonly AddonCopy[] {
  return [
    { name: t('appSettings.addons.cliName'), how: t('appSettings.addons.cliHow') },
    { name: t('appSettings.addons.browserName'), how: t('appSettings.addons.browserHow') },
    { name: t('appSettings.addons.editorName'), how: t('appSettings.addons.editorHow') },
  ];
}

/** The text of Settings > Shortcuts. */
export const SHORTCUT_COPY = {
  title: 'Keyboard shortcuts',
  loading: 'Loading shortcuts',
  failed: 'Shortcuts could not be loaded.',
  toggle: 'Keyboard shortcuts are on',
  search: 'Search shortcuts',
  command: 'Command',
  shortcut: 'Shortcut',
  actions: 'Actions',
  notSet: 'Not set',
  noMatch: 'No shortcut matches the search.',
  restore: 'Restore Defaults',
  editButton: 'Edit',
  removeButton: 'Remove',
  resetOneButton: 'Reset',
  capturePlaceholder: 'Press the new combination',
  needsModifier: 'Use at least one of Ctrl, Alt or Shift.',
  needsModifierMac: 'Use at least one of Control, Option, Shift or Command.',
  system: 'This combination is reserved by the operating system.',
  capture: (label: string): string => `New shortcut for ${label}`,
  edit: (label: string): string => `Edit the shortcut of ${label}`,
  remove: (label: string): string => `Remove the shortcut of ${label}`,
  resetOne: (label: string): string => `Reset the shortcut of ${label}`,
  inUse: (label: string): string => `Already used by ${label}.`,
} as const;
