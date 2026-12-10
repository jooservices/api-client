import type { HttpRequest } from '@api-client/requests';
import { CodeView, useI18n } from '@api-client/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { sendMessageOf, type SendOrigin } from '../request/send-message.js';
import type { SnippetApi, SnippetSettings, SnippetTarget } from './api.js';

/** How long the panel waits after the last change of the request before it asks for a new snippet. */
const DEBOUNCE_MS = 150;

const DEFAULT_TARGET = 'curl:cURL';

const DEFAULT_SETTINGS: SnippetSettings = {
  indentType: 'space',
  indentCount: 2,
  trimBody: true,
  followRedirects: true,
  timeoutMs: 0,
  includeCookies: true,
};

type Snippet =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly text: string }
  | { readonly status: 'unavailable'; readonly message: string };

export interface CodePanelProps {
  readonly api: SnippetApi;
  /** The request of the open tab; undefined while no request is open. */
  readonly request: HttpRequest | undefined;
  /** Where the request is sent from: the workspace, the saved request and the environment. */
  readonly origin: Omit<SendOrigin, 'requestId'>;
  readonly onOpenLink: (url: string) => void;
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}): ReactNode {
  return (
    <label style={{ display: 'flex', gap: 'var(--space-1)' }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
}): ReactNode {
  return (
    <label style={{ display: 'grid', gap: 'var(--space-1)' }}>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isInteger(next) && next >= min && next <= max) onChange(next);
        }}
      />
    </label>
  );
}

/** The settings of the panel: indentation, trimming, redirects, timeout and cookies (FR-REQ-10-4). */
function SettingsForm({
  settings,
  onChange,
}: {
  readonly settings: SnippetSettings;
  readonly onChange: (settings: SnippetSettings) => void;
}): ReactNode {
  const { t } = useI18n();
  const set = <K extends keyof SnippetSettings>(key: K, value: SnippetSettings[K]): void => {
    onChange({ ...settings, [key]: value });
  };
  return (
    <fieldset style={{ display: 'grid', gap: 'var(--space-1)' }}>
      <legend>{t('code.settings')}</legend>
      <label style={{ display: 'grid', gap: 'var(--space-1)' }}>
        {t('code.indentType')}
        <select
          value={settings.indentType}
          onChange={(event) => {
            set('indentType', event.target.value === 'tab' ? 'tab' : 'space');
          }}
        >
          <option value="space">{t('code.indentSpace')}</option>
          <option value="tab">{t('code.indentTab')}</option>
        </select>
      </label>
      <NumberField
        label={t('code.indentCount')}
        value={settings.indentCount}
        min={1}
        max={8}
        onChange={(value) => {
          set('indentCount', value);
        }}
      />
      <Toggle
        label={t('code.trimBody')}
        checked={settings.trimBody}
        onChange={(value) => {
          set('trimBody', value);
        }}
      />
      <Toggle
        label={t('code.followRedirects')}
        checked={settings.followRedirects}
        onChange={(value) => {
          set('followRedirects', value);
        }}
      />
      <NumberField
        label={t('code.timeout')}
        value={settings.timeoutMs}
        min={0}
        max={3_600_000}
        onChange={(value) => {
          set('timeoutMs', value);
        }}
      />
      <Toggle
        label={t('code.includeCookies')}
        checked={settings.includeCookies}
        onChange={(value) => {
          set('includeCookies', value);
        }}
      />
    </fieldset>
  );
}

/** What the panel remembers: loaded once from the profile, saved at every change. */
function useRemembered(api: SnippetApi): {
  readonly loaded: boolean;
  readonly target: string;
  readonly settings: SnippetSettings;
  readonly choose: (target: string, settings: SnippetSettings) => void;
} {
  const [loaded, setLoaded] = useState(false);
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  useEffect(() => {
    let current = true;
    api.state().then(
      (state) => {
        if (!current) return;
        setTarget(state.target);
        setSettings(state.settings);
        setLoaded(true);
      },
      () => {
        if (current) setLoaded(true);
      },
    );
    return () => {
      current = false;
    };
  }, [api]);
  const choose = (nextTarget: string, nextSettings: SnippetSettings): void => {
    setTarget(nextTarget);
    setSettings(nextSettings);
    api.remember({ target: nextTarget, settings: nextSettings }).catch(() => undefined);
  };
  return { loaded, target, settings, choose };
}

/** The snippet of the request for the chosen target; it is asked for again, after a pause, whenever an input changes. */
function useSnippet(
  api: SnippetApi,
  request: HttpRequest | undefined,
  origin: CodePanelProps['origin'],
  input: {
    readonly ready: boolean;
    readonly target: string;
    readonly settings: SnippetSettings;
    readonly reveal: boolean;
  },
): Snippet {
  const [snippet, setSnippet] = useState<Snippet>({ status: 'loading' });
  const { workspaceId, elementId, environmentId } = origin;
  const { ready, target, settings, reveal } = input;
  useEffect(() => {
    if (!ready || request === undefined) return undefined;
    let current = true;
    const timer = setTimeout(() => {
      api
        .generate({
          request: sendMessageOf(request, { requestId: 'snippet', workspaceId, elementId, environmentId }, true),
          target,
          settings,
          reveal,
        })
        .then(
          (outcome) => {
            if (current)
              setSnippet(
                outcome.ok
                  ? { status: 'ready', text: outcome.text }
                  : { status: 'unavailable', message: outcome.message },
              );
          },
          (error: unknown) => {
            if (current) setSnippet({ status: 'unavailable', message: (error as Error).message });
          },
        );
    }, DEBOUNCE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [api, request, workspaceId, elementId, environmentId, ready, target, settings, reveal]);
  return snippet;
}

/** The Code panel of the right sidebar: the open request as code in one of the 35 targets (F-REQ-10). */
export function CodePanel({ api, request, origin, onOpenLink }: CodePanelProps): ReactNode {
  const { t } = useI18n();
  const [targets, setTargets] = useState<readonly SnippetTarget[]>([]);
  const [reveal, setReveal] = useState(false);
  const remembered = useRemembered(api);
  useEffect(() => {
    let current = true;
    api.targets().then(
      (list) => {
        if (current) setTargets(list);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [api]);
  const snippet = useSnippet(api, request, origin, {
    ready: remembered.loaded,
    target: remembered.target,
    settings: remembered.settings,
    reveal,
  });
  const body = useMemo((): ReactNode => {
    if (request === undefined) return <p>{t('code.noRequest')}</p>;
    if (snippet.status === 'loading') return <p>{t('code.loading')}</p>;
    if (snippet.status === 'unavailable')
      return <p role="status">{t('code.unavailable', { message: snippet.message })}</p>;
    return (
      <CodeView text={snippet.text} language="text" label={t('code.snippet')} wrap={false} onOpenLink={onOpenLink} />
    );
  }, [request, snippet, onOpenLink, t]);
  return (
    <section aria-label={t('code.title')} style={{ display: 'grid', gap: 'var(--space-2)', padding: 'var(--space-2)' }}>
      <h2>{t('code.title')}</h2>
      <label style={{ display: 'grid', gap: 'var(--space-1)' }}>
        {t('code.language')}
        <select
          value={remembered.target}
          onChange={(event) => {
            remembered.choose(event.target.value, remembered.settings);
          }}
        >
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.label}
            </option>
          ))}
        </select>
      </label>
      <SettingsForm
        settings={remembered.settings}
        onChange={(settings) => {
          remembered.choose(remembered.target, settings);
        }}
      />
      <Toggle label={t('code.revealSecrets')} checked={reveal} onChange={setReveal} />
      {body}
    </section>
  );
}
