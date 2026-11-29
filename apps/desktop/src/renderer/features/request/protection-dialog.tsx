import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { ProtectionPrompt } from '../../shell/use-executions.js';

export interface ProtectionDialogProps {
  readonly prompt: ProtectionPrompt;
  /** `send` is false when the person cancels; `skipToday` is the "do not ask again today" box. */
  readonly onAnswer: (send: boolean, skipToday: boolean) => void;
}

/** The question before a write is sent in a protected environment: what is sent, where, and "not again today". */
function ProtectionDialog({ prompt, onAnswer }: ProtectionDialogProps): ReactNode {
  const { t } = useI18n();
  const [skipToday, setSkipToday] = useState(false);
  return (
    <Dialog
      title={t('protection.title')}
      onEscape={() => {
        onAnswer(false, false);
      }}
    >
      <p>
        <strong>{prompt.method}</strong> {prompt.url}
      </p>
      <p>
        {t('protection.environment')} <strong>{prompt.environmentName}</strong> {t('protection.protectedSuffix')}
      </p>
      <label>
        <input
          type="checkbox"
          checked={skipToday}
          onChange={(event) => {
            setSkipToday(event.target.checked);
          }}
        />
        {t('protection.skipToday')}
      </label>
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button
          type="button"
          onClick={() => {
            onAnswer(true, skipToday);
          }}
        >
          {t('protection.send')}
        </button>
        <button
          type="button"
          data-autofocus
          onClick={() => {
            onAnswer(false, false);
          }}
        >
          {t('action.cancel')}
        </button>
      </div>
    </Dialog>
  );
}

/** The dialog while a send waits for the answer; nothing otherwise. */
export function ProtectionLayer({
  prompt,
  onAnswer,
}: {
  readonly prompt: ProtectionPrompt | undefined;
  readonly onAnswer: ProtectionDialogProps['onAnswer'];
}): ReactNode {
  return prompt === undefined ? null : <ProtectionDialog prompt={prompt} onAnswer={onAnswer} />;
}
