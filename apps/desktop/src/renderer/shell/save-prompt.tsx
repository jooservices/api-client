import { Dialog, useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { CloseAnswer } from './tab-store.js';

/** Prompts Save / Don't save / Cancel before closing tabs or signing out with unsaved edits. */
export function SavePrompt({
  title,
  message,
  onAnswer,
}: {
  readonly title: string;
  readonly message?: string | undefined;
  readonly onAnswer: (answer: CloseAnswer) => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <Dialog
      title={title}
      onEscape={() => {
        onAnswer('cancel');
      }}
    >
      {message === undefined ? null : <p>{message}</p>}
      <button
        type="button"
        onClick={() => {
          onAnswer('save');
        }}
      >
        {t('action.save')}
      </button>
      <button
        type="button"
        onClick={() => {
          onAnswer('discard');
        }}
      >
        {t('action.dontSave')}
      </button>
      <button
        type="button"
        data-autofocus
        onClick={() => {
          onAnswer('cancel');
        }}
      >
        {t('action.cancel')}
      </button>
    </Dialog>
  );
}
