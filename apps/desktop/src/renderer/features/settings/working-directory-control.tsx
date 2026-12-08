import { useI18n } from '@api-client/ui';
import { useEffect, useState, type ReactNode } from 'react';
import type { OptionControlProps } from './option-control.js';

/** What the working directory option needs from the machine: its default folder and a folder dialog. */
export interface WorkingDirectoryAccess {
  readonly defaultPath: () => Promise<string>;
  readonly choose: () => Promise<string | undefined>;
}

/** The working directory option: the folder in use (the operating system default while empty), Browse and the default. */
export function WorkingDirectoryControl({
  value,
  onChange,
  access,
}: OptionControlProps & { readonly access: WorkingDirectoryAccess }): ReactNode {
  const { t } = useI18n();
  const label = t('appSettings.option.workingDirectory.path');
  const [fallback, setFallback] = useState('');
  useEffect(() => {
    let current = true;
    access.defaultPath().then(
      (path) => {
        if (current) setFallback(path);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [access]);
  const chosen = String(value);
  return (
    <div style={{ display: 'grid', gap: 'var(--space-1)' }}>
      <span>{label}</span>
      <output aria-label={label}>{chosen === '' ? fallback : chosen}</output>
      <small style={{ color: 'var(--color-muted)' }}>
        {t('appSettings.workingDirectory.current', { path: chosen === '' ? fallback : chosen })}
      </small>
      <span style={{ display: 'flex', gap: 'var(--space-1)' }}>
        <button
          type="button"
          onClick={() => {
            void access.choose().then((path) => {
              if (path !== undefined) void onChange(path);
            });
          }}
        >
          {t('appSettings.workingDirectory.browse')}
        </button>
        <button
          type="button"
          disabled={chosen === ''}
          onClick={() => {
            void onChange('');
          }}
        >
          {t('appSettings.workingDirectory.useDefault')}
        </button>
      </span>
    </div>
  );
}
