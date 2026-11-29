import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

export interface RecoveryKeyDialogProps {
  readonly recoveryKey: string;
  readonly copy: (text: string) => Promise<void>;
  readonly onSaved: () => void;
}

/** Shows the recovery key once; the user copies it and confirms that it was saved before continuing. */
export function RecoveryKeyDialog({ recoveryKey, copy, onSaved }: RecoveryKeyDialogProps): ReactNode {
  const { t } = useI18n();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <Dialog title={t('recoveryKey.title')} onEscape={() => undefined}>
      <p>{t('recoveryKey.message')}</p>
      <p>
        <code aria-label={t('profiles.recoveryKey')} data-testid="recovery-key">
          {recoveryKey}
        </code>
      </p>
      <button
        type="button"
        onClick={() => {
          void copy(recoveryKey).then(() => {
            setCopied(true);
          });
        }}
      >
        {copied ? t('action.copied') : t('action.copy')}
      </button>
      <label style={{ display: 'block', margin: 'var(--space-3) 0' }}>
        <input
          type="checkbox"
          checked={saved}
          onChange={(event) => {
            setSaved(event.target.checked);
          }}
        />{' '}
        {t('recoveryKey.savedConfirm')}
      </label>
      <button type="button" disabled={!saved} onClick={onSaved}>
        {t('action.continue')}
      </button>
    </Dialog>
  );
}
