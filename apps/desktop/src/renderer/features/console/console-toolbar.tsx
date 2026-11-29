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
  return (
    <div role="toolbar" aria-label="Console tools" style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
      <label>
        Level{' '}
        <select
          value={filter.level}
          onChange={(event) => {
            onFilter({ ...filter, level: event.target.value as LevelFilter });
          }}
        >
          <option value="all">All levels</option>
          <option value="info">Info</option>
          <option value="warn">Warnings</option>
          <option value="error">Errors</option>
        </select>
      </label>
      <label>
        Type{' '}
        <select
          value={filter.type}
          onChange={(event) => {
            onFilter({ ...filter, type: event.target.value as TypeFilter });
          }}
        >
          <option value="all">All types</option>
          <option value="network">Network</option>
          <option value="log">Script logs</option>
        </select>
      </label>
      <input
        type="search"
        aria-label="Search the console"
        placeholder="Search"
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
        Timestamps
      </label>
      <label>
        <input
          type="checkbox"
          checked={filter.hideNetwork}
          onChange={(event) => {
            onFilter({ ...filter, hideNetwork: event.target.checked });
          }}
        />{' '}
        Hide network
      </label>
      <button type="button" aria-pressed={showRaw} onClick={onToggleRaw}>
        {showRaw ? 'Hide raw values' : 'Show raw values'}
      </button>
      <button type="button" onClick={onCopy}>
        Copy
      </button>
      <button type="button" onClick={onClear}>
        Clear
      </button>
      <button type="button" aria-label="Close the console" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
