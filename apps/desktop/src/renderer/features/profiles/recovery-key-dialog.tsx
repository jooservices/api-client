import { Dialog } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

export interface RecoveryKeyDialogProps {
  readonly recoveryKey: string;
  readonly copy: (text: string) => Promise<void>;
  readonly onSaved: () => void;
}

/** Shows the recovery key once; the user copies it and confirms that it was saved before continuing. */
export function RecoveryKeyDialog({ recoveryKey, copy, onSaved }: RecoveryKeyDialogProps): ReactNode {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <Dialog title="Your recovery key" onEscape={() => undefined}>
      <p>
        This key is shown only once. It is the only way to reset your password, because your password protects your
        encrypted data.
      </p>
      <p>
        <code aria-label="Recovery key" data-testid="recovery-key">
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
        {copied ? 'Copied' : 'Copy'}
      </button>
      <label style={{ display: 'block', margin: 'var(--space-3) 0' }}>
        <input
          type="checkbox"
          checked={saved}
          onChange={(event) => {
            setSaved(event.target.checked);
          }}
        />{' '}
        I saved my recovery key
      </label>
      <button type="button" disabled={!saved} onClick={onSaved}>
        Continue
      </button>
    </Dialog>
  );
}
