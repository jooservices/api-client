import type { ReactNode } from 'react';
import type { BodyFormat } from './format.js';

export type ViewName = 'pretty' | 'raw' | 'preview' | 'visualize';

const VIEWS: readonly { id: ViewName; label: string }[] = [
  { id: 'pretty', label: 'Pretty' },
  { id: 'raw', label: 'Raw' },
  { id: 'preview', label: 'Preview' },
  { id: 'visualize', label: 'Visualize' },
];

const FORMATS: readonly { id: BodyFormat; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'json', label: 'JSON' },
  { id: 'xml', label: 'XML' },
  { id: 'html', label: 'HTML' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'text', label: 'Text' },
  { id: 'base64', label: 'Base64' },
];

const ENCODINGS = ['utf-8', 'utf-16le', 'utf-16be', 'iso-8859-1', 'windows-1252', 'shift_jis', 'gb18030'] as const;

export interface ViewerToolbarProps {
  readonly view: ViewName;
  readonly format: BodyFormat;
  /** The encoding in use, detected or chosen. */
  readonly encoding: string;
  readonly wrap: boolean;
  readonly onView: (view: ViewName) => void;
  readonly onFormat: (format: BodyFormat) => void;
  readonly onEncoding: (encoding: string) => void;
  readonly onWrap: (wrap: boolean) => void;
  readonly onCopy: () => void;
  readonly onSave: () => void;
}

/** The controls above the body: views, format, encoding, wrap, copy and save. */
export function ViewerToolbar(props: ViewerToolbarProps): ReactNode {
  const encodings = ENCODINGS.includes(props.encoding as (typeof ENCODINGS)[number])
    ? ENCODINGS
    : [props.encoding, ...ENCODINGS];
  return (
    <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
      <div role="tablist" aria-label="Body views">
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={props.view === id}
            disabled={id === 'visualize'}
            title={id === 'visualize' ? 'Available with scripts' : undefined}
            onClick={() => {
              props.onView(id);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <label>
        Format
        <select
          value={props.format}
          onChange={(event) => {
            props.onFormat(event.target.value as BodyFormat);
          }}
        >
          {FORMATS.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Encoding
        <select
          value={props.encoding}
          onChange={(event) => {
            props.onEncoding(event.target.value);
          }}
        >
          {encodings.map((encoding) => (
            <option key={encoding} value={encoding}>
              {encoding}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={props.wrap}
          onChange={(event) => {
            props.onWrap(event.target.checked);
          }}
        />
        Wrap lines
      </label>
      <button type="button" onClick={props.onCopy}>
        Copy
      </button>
      <button type="button" onClick={props.onSave}>
        Save to file
      </button>
    </div>
  );
}
