/** The text of the settings window, in one place so that it can be translated (NFR-L10N-01). */
export const TABS = [
  { id: 'general', title: 'General' },
  { id: 'themes', title: 'Themes' },
  { id: 'shortcuts', title: 'Shortcuts' },
  { id: 'data', title: 'Data' },
  { id: 'addons', title: 'Add-ons' },
  { id: 'certificates', title: 'Certificates' },
  { id: 'proxy', title: 'Proxy' },
  { id: 'update', title: 'Update' },
  { id: 'about', title: 'About' },
] as const;

export type TabId = (typeof TABS)[number]['id'];

/** The tabs whose content arrives with a later story, and the story that delivers it. */
export const LATER: Readonly<Partial<Record<TabId, string>>> = {
  themes: 'Themes arrive with the appearance settings.',
  certificates: 'CA and client certificates arrive with the network settings.',
  proxy: 'Proxy settings arrive with the network settings.',
};

export const SECTIONS: Readonly<Record<string, string>> = {
  request: 'Request',
  workingDirectory: 'Working directory',
  headers: 'Headers',
  ui: 'User interface',
  editor: 'Editor',
  application: 'Application',
  update: 'Update',
};

export interface Label {
  readonly label: string;
  readonly hint?: string;
  /** The text of each choice of a choice option. */
  readonly choices?: Readonly<Record<string, string>>;
}

export const LABELS: Readonly<Record<string, Label>> = {
  'request.httpVersion': {
    label: 'HTTP version',
    choices: { auto: 'Auto', http1: 'HTTP/1.x', http2: 'HTTP/2' },
  },
  'request.timeoutMs': { label: 'Request timeout (ms)', hint: '0 never times out.' },
  'request.maxResponseMb': { label: 'Max response size (MB)', hint: '0 means no limit.' },
  'request.verifyTls': { label: 'SSL certificate verification' },
  'request.tlsKeyLog': { label: 'SSL/TLS key log', hint: 'Writes an SSLKEYLOGFILE for tools such as Wireshark.' },
  'request.useCookies': { label: 'Use cookies' },
  'request.responseFormat': { label: 'Response format detection', choices: { auto: 'Auto', json: 'Force JSON' } },
  'request.languageDetection': { label: 'Language detection for raw bodies' },
  'workingDirectory.path': { label: 'Working directory' },
  'workingDirectory.readOutside': { label: 'Read files outside the working directory' },
  'headers.noCache': { label: 'Send no-cache header' },
  'headers.clientToken': { label: 'Send client token header' },
  'headers.retainOnLinks': { label: 'Retain headers when clicking on links in a response' },
  'headers.followRedirects': { label: 'Automatically follow redirects' },
  'ui.openInNewTab': { label: 'Always open sidebar item in new tab' },
  'ui.askBeforeClosingUnsaved': { label: 'Always ask when closing unsaved tabs' },
  'ui.tabIcons': { label: 'Show icons with tab names' },
  'ui.twoPane': { label: 'Two-pane view', hint: 'Shows the response beside the request.' },
  'ui.variableAutocomplete': { label: 'Variable autocomplete' },
  'ui.documentationEditor': {
    label: 'Default documentation editor',
    choices: { markdown: 'Markdown', rich: 'Rich text' },
  },
  'editor.fontFamily': { label: 'Font family', hint: 'A comma-separated list; the first available font is used.' },
  'editor.fontSize': { label: 'Font size (px)' },
  'editor.indentCount': { label: 'Indentation count' },
  'editor.indentType': { label: 'Indentation type', choices: { space: 'Space', tab: 'Tab' } },
  'editor.autoCloseBrackets': { label: 'Auto close brackets' },
  'editor.autoCloseQuotes': { label: 'Auto close quotes' },
  'editor.lineWrap': { label: 'Line wrap' },
  'editor.lineNumbers': { label: 'Show line numbers' },
  'application.language': { label: 'Language of the interface', hint: 'English is the source language.' },
  'application.autosave': { label: 'Autosave' },
  'application.telemetry': {
    label: 'Send anonymous usage data',
    hint: 'Off by default; nothing is sent while it is off.',
  },
  'application.notificationBadge': { label: 'Show notification badge on app icon' },
  'application.checkForUpdates': { label: 'Check for updates automatically' },
  'application.hardwareAcceleration': { label: 'Hardware acceleration' },
  'update.autoDownload': { label: 'Download updates automatically' },
};

const CLI_ADDON = {
  name: 'Command line (apiclient)',
  how: 'The command line shares the database of the app. Standalone binaries and the npm package arrive with the release builds.',
};

export const ADDONS = [
  CLI_ADDON,
  {
    name: 'Browser capture extension',
    how: 'It arrives with traffic capture; install it from the browser store when it is published.',
  },
  {
    name: 'Editor extension',
    how: 'It arrives with the editor extension; install it from the editor marketplace when it is published.',
  },
] as const;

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
