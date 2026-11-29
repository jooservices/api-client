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
  const [settings, setSettings] = useState(initial);
  const [problem, setProblem] = useState('');
  return (
    <form
      aria-label="History settings"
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
        Save responses in history
      </label>
      <label>
        Keep at most
        <input
          type="number"
          aria-label="Maximum entries"
          value={settings.maxEntries}
          onChange={(event) => {
            setSettings({ ...settings, maxEntries: number(event.target.value) });
          }}
        />
        entries
      </label>
      <label>
        for at most
        <input
          type="number"
          aria-label="Maximum age in days"
          value={settings.maxAgeDays}
          onChange={(event) => {
            setSettings({ ...settings, maxAgeDays: number(event.target.value) });
          }}
        />
        days
      </label>
      {problem === '' ? null : <p role="alert">{problem}</p>}
      <button type="submit">Save settings</button>
    </form>
  );
}
