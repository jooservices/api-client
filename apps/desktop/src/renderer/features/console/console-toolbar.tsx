import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { ConsoleFilter, LevelFilter, TypeFilter } from './filter.js';

export interface ConsoleToolbarProps {
  readonly filter: ConsoleFilter;
  readonly onFilter: (filter: ConsoleFilter) => void;
  readonly timestamps: boolean;
  readonly onTimestamps: (shown: boolean) => void;
  readonly showRaw: boolean;
  readonly onToggleRaw: () => void;
  readonly onClear: () => void;
  readonly onCopy: () => void;
  readonly onClose: () => void;
}

/** The controls above the list: filters, search, timestamps, hide network, raw values, clear, copy and close. */
export function ConsoleToolbar({
  filter,
  onFilter,
  timestamps,
  onTimestamps,
  showRaw,
  onToggleRaw,
  onClear,
  onCopy,
  onClose,
}: ConsoleToolbarProps): ReactNode {
  const { t } = useI18n();
  return (
    <div
      role="toolbar"
      aria-label={t('console.tools')}
      style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}
    >
      <label>
        {t('console.level')}{' '}
        <select
          value={filter.level}
          onChange={(event) => {
            onFilter({ ...filter, level: event.target.value as LevelFilter });
          }}
        >
          <option value="all">{t('console.allLevels')}</option>
          <option value="info">{t('console.info')}</option>
          <option value="warn">{t('console.warnings')}</option>
          <option value="error">{t('console.errors')}</option>
        </select>
      </label>
      <label>
        {t('console.type')}{' '}
        <select
          value={filter.type}
          onChange={(event) => {
            onFilter({ ...filter, type: event.target.value as TypeFilter });
          }}
        >
          <option value="all">{t('console.allTypes')}</option>
          <option value="network">{t('console.network')}</option>
          <option value="log">{t('console.scriptLogs')}</option>
        </select>
      </label>
      <input
        type="search"
        aria-label={t('console.search')}
        placeholder={t('header.search')}
        value={filter.text}
        onChange={(event) => {
          onFilter({ ...filter, text: event.target.value });
        }}
      />
      <label>
        <input
          type="checkbox"
          checked={timestamps}
          onChange={(event) => {
            onTimestamps(event.target.checked);
          }}
        />{' '}
        {t('console.timestamps')}
      </label>
      <label>
        <input
          type="checkbox"
          checked={filter.hideNetwork}
          onChange={(event) => {
            onFilter({ ...filter, hideNetwork: event.target.checked });
          }}
        />{' '}
        {t('console.hideNetwork')}
      </label>
      <button type="button" aria-pressed={showRaw} onClick={onToggleRaw}>
        {showRaw ? t('console.hideRaw') : t('console.showRaw')}
      </button>
      <button type="button" onClick={onCopy}>
        {t('action.copy')}
      </button>
      <button type="button" onClick={onClear}>
        {t('action.clear')}
      </button>
      <button type="button" aria-label={t('console.close')} onClick={onClose}>
        ×
      </button>
    </div>
  );
}
