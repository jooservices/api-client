import { Dialog } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { ProtectionPrompt } from '../../shell/use-executions.js';

export interface ProtectionDialogProps {
  readonly prompt: ProtectionPrompt;
  /** `send` is false when the person cancels; `skipToday` is the "do not ask again today" box. */
  readonly onAnswer: (send: boolean, skipToday: boolean) => void;
}

/** The question before a write is sent in a protected environment: what is sent, where, and "not again today". */
function ProtectionDialog({ prompt, onAnswer }: ProtectionDialogProps): ReactNode {
  const [skipToday, setSkipToday] = useState(false);
  return (
    <Dialog
      title="Send a request that writes data?"
      onEscape={() => {
        onAnswer(false, false);
      }}
    >
      <p>
        <strong>{prompt.method}</strong> {prompt.url}
      </p>
      <p>
        Environment: <strong>{prompt.environmentName}</strong> (protected)
      </p>
      <label>
        <input
          type="checkbox"
          checked={skipToday}
          onChange={(event) => {
            setSkipToday(event.target.checked);
          }}
        />
        Do not ask again for this request today
      </label>
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button
          type="button"
          onClick={() => {
            onAnswer(true, skipToday);
          }}
        >
          Send
        </button>
        <button
          type="button"
          data-autofocus
          onClick={() => {
            onAnswer(false, false);
          }}
        >
          Cancel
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
