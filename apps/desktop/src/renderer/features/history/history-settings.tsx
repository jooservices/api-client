import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { HistoryApi, HistorySettingsView } from './api.js';

const number = (value: string): number => (value === '' ? 0 : Number(value));

/** "Save responses in history" and how much history is kept: the number of entries and their age. */
export function HistorySettings({
  api,
  initial,
  onSaved,
}: {
  readonly api: HistoryApi;
  readonly initial: HistorySettingsView;
  readonly onSaved: () => void;
}): ReactNode {
  const { t } = useI18n();
  const [settings, setSettings] = useState(initial);
  const [problem, setProblem] = useState('');
  return (
    <form
      aria-label={t('history.settingsTitle')}
      onSubmit={(event) => {
        event.preventDefault();
        void api.saveSettings(settings).then((outcome) => {
          setProblem(outcome.ok ? '' : outcome.message);
          if (outcome.ok) onSaved();
        });
      }}
    >
      <label>
        <input
          type="checkbox"
          checked={settings.saveResponses}
          onChange={(event) => {
            setSettings({ ...settings, saveResponses: event.target.checked });
          }}
        />
        {t('history.saveResponses')}
      </label>
      <label>
        {t('history.keepAtMost')}
        <input
          type="number"
          aria-label={t('history.maxEntries')}
          value={settings.maxEntries}
          onChange={(event) => {
            setSettings({ ...settings, maxEntries: number(event.target.value) });
          }}
        />
        {t('history.entries')}
      </label>
      <label>
        {t('history.forAtMost')}
        <input
          type="number"
          aria-label={t('history.maxAgeDays')}
          value={settings.maxAgeDays}
          onChange={(event) => {
            setSettings({ ...settings, maxAgeDays: number(event.target.value) });
          }}
        />
        {t('history.days')}
      </label>
      {problem === '' ? null : <p role="alert">{problem}</p>}
      <button type="submit">{t('history.saveSettings')}</button>
    </form>
  );
}
