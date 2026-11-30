import {
  DEFAULT_REQUEST_SETTINGS,
  HTTP_VERSIONS,
  MAX_REDIRECT_LIMIT,
  SETTING_DEFINITIONS,
  TLS_PROTOCOLS,
  settingChange,
  settingsOf,
  type DraftChange,
  type HttpRequest,
  type HttpVersion,
  type SettingDefinition,
  type SettingName,
  type SettingValues,
} from '@api-client/requests';
import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

type Edit = (change: DraftChange) => void;

const VERSION_LABELS: Readonly<Record<HttpVersion, string>> = { auto: 'Auto', http1: 'HTTP/1.x', http2: 'HTTP/2' };

/** True when the request overrides the setting, so that it can be taken back to the default. */
export function isOverridden(request: HttpRequest, name: SettingName): boolean {
  if (name === 'encodeUrl') return request.encodeUrlAutomatically !== DEFAULT_REQUEST_SETTINGS.encodeUrl;
  if (name === 'verifyTls') return request.verifyTls !== DEFAULT_REQUEST_SETTINGS.verifyTls;
  return name in request.settings;
}

interface ControlProps<N extends SettingName> {
  readonly label: string;
  readonly value: SettingValues[N];
  readonly set: (value: SettingValues[N]) => void;
}

function Toggle({ label, value, set }: ControlProps<'verifyTls'>): ReactNode {
  return (
    <label>
      <input
        type="checkbox"
        checked={value}
        onChange={(event) => {
          set(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}

function Version({ label, value, set }: ControlProps<'httpVersion'>): ReactNode {
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={(event) => {
          set(event.target.value as HttpVersion);
        }}
      >
        {HTTP_VERSIONS.map((version) => (
          <option key={version} value={version}>
            {VERSION_LABELS[version]}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A whole number: it is kept as text while the user types and only a valid one is applied. */
function WholeNumber({
  label,
  value,
  set,
  max,
  hint,
}: ControlProps<'timeoutMs'> & { readonly max: number; readonly hint: string }): ReactNode {
  const [text, setText] = useState<string | undefined>(undefined);
  const shown = text ?? String(value);
  const valid = /^\d+$/.test(shown) && Number(shown) <= max;
  return (
    <label>
      {label}
      <input
        inputMode="numeric"
        value={shown}
        aria-invalid={!valid}
        onChange={(event) => {
          setText(event.target.value);
          if (/^\d+$/.test(event.target.value) && Number(event.target.value) <= max) set(Number(event.target.value));
        }}
        onBlur={() => {
          setText(undefined);
        }}
      />
      {valid ? null : <span role="alert">{hint}</span>}
    </label>
  );
}

function Protocols({ label, value, set }: ControlProps<'disabledTlsProtocols'>): ReactNode {
  return (
    <fieldset>
      <legend>{label}</legend>
      {TLS_PROTOCOLS.map((protocol) => (
        <label key={protocol}>
          <input
            type="checkbox"
            checked={value.includes(protocol)}
            onChange={(event) => {
              set(event.target.checked ? [...value, protocol] : value.filter((item) => item !== protocol));
            }}
          />
          {protocol}
        </label>
      ))}
    </fieldset>
  );
}

/** Cipher suites, one per line in the order they are offered; the list is applied when the field loses the focus. */
function Ciphers({ label, value, set }: ControlProps<'cipherSuites'>): ReactNode {
  const [text, setText] = useState<string | undefined>(undefined);
  return (
    <label>
      {label}
      <textarea
        rows={3}
        value={text ?? value.join('\n')}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onBlur={() => {
          const lines = (text ?? value.join('\n'))
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line !== '');
          setText(undefined);
          if (lines.join('\n') !== value.join('\n') && lines.every((line) => /^[A-Za-z0-9_-]+$/.test(line))) set(lines);
        }}
      />
    </label>
  );
}

type ToggleName = Exclude<
  SettingName,
  'httpVersion' | 'maxRedirects' | 'timeoutMs' | 'disabledTlsProtocols' | 'cipherSuites'
>;

const NOT_TOGGLES: readonly SettingName[] = [
  'httpVersion',
  'maxRedirects',
  'timeoutMs',
  'disabledTlsProtocols',
  'cipherSuites',
];

const isToggle = (name: SettingName): name is ToggleName => !NOT_TOGGLES.includes(name);

/** The control of one setting. */
function Control({
  definition,
  request,
  edit,
}: {
  readonly definition: SettingDefinition;
  readonly request: HttpRequest;
  readonly edit: Edit;
}): ReactNode {
  const settings = settingsOf(request);
  const { name, label } = definition;
  if (isToggle(name)) {
    return (
      <Toggle
        label={label}
        value={settings[name]}
        set={(value) => {
          edit(settingChange(name, value));
        }}
      />
    );
  }
  if (name === 'httpVersion') {
    return (
      <Version
        label={label}
        value={settings[name]}
        set={(value) => {
          edit(settingChange(name, value));
        }}
      />
    );
  }
  if (name === 'disabledTlsProtocols') {
    return (
      <Protocols
        label={label}
        value={settings[name]}
        set={(value) => {
          edit(settingChange(name, value));
        }}
      />
    );
  }
  if (name === 'cipherSuites') {
    return (
      <Ciphers
        label={label}
        value={settings[name]}
        set={(value) => {
          edit(settingChange(name, value));
        }}
      />
    );
  }
  const redirects = name === 'maxRedirects';
  return (
    <WholeNumber
      label={label}
      value={settings[name]}
      max={redirects ? MAX_REDIRECT_LIMIT : Number.MAX_SAFE_INTEGER}
      hint={
        redirects
          ? `Enter a whole number from 0 to ${String(MAX_REDIRECT_LIMIT)}.`
          : 'Enter a whole number of milliseconds, 0 or more.'
      }
      set={(value) => {
        edit(settingChange(name, value));
      }}
    />
  );
}

/** The Settings tab: the 14 settings of the request with what they do, where the application settings hold a default. */
export function SettingsPanel({ request, edit }: { readonly request: HttpRequest; readonly edit: Edit }): ReactNode {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t('request.settingsGroup')}>
      {SETTING_DEFINITIONS.map((definition) => (
        <div key={definition.name} data-setting={definition.name}>
          <Control definition={definition} request={request} edit={edit} />
          <p>{definition.description}</p>
          {definition.hasGlobalDefault ? (
            <button type="button" disabled title={t('request.settingsGlobalHint')}>
              {t('request.settingsDefault')}
            </button>
          ) : null}
          {isOverridden(request, definition.name) ? (
            <button
              type="button"
              aria-label={t('request.settingsResetAria', { label: definition.label })}
              onClick={() => {
                edit({ kind: 'resetSetting', name: definition.name });
              }}
            >
              {t('request.settingsReset')}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
