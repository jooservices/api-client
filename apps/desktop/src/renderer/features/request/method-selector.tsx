import { isValidMethod, STANDARD_METHODS } from '@api-client/requests';
import { MenuButton, methodColor, type MenuItem } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

export interface MethodSelectorProps {
  readonly value: string;
  /** Custom methods the profile has used before. */
  readonly custom: readonly string[];
  readonly onChange: (method: string) => void;
  /** Called when a new custom method is typed, so it is remembered. */
  readonly onRemember: (method: string) => void;
}

/** The method dropdown: the standard methods in their colours, remembered custom ones, and "Type a new method". */
export function MethodSelector({ value, custom, onChange, onRemember }: MethodSelectorProps): ReactNode {
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const invalid = draft !== '' && !isValidMethod(draft);
  const items: MenuItem[] = [
    ...[...STANDARD_METHODS, ...custom].map((method) => ({
      label: method,
      color: methodColor(method),
      onSelect: () => {
        onChange(method);
      },
    })),
    {
      label: 'Type a new method',
      onSelect: () => {
        setTyping(true);
      },
    },
  ];
  const add = (): void => {
    if (draft === '' || invalid) return;
    onRemember(draft);
    onChange(draft);
    setDraft('');
    setTyping(false);
  };
  return (
    <span>
      <MenuButton label="HTTP method" items={items}>
        <span style={{ color: methodColor(value), fontWeight: 600 }}>{value}</span>
      </MenuButton>
      {typing ? (
        <span>
          <input
            aria-label="New method"
            aria-invalid={invalid}
            data-autofocus
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') add();
              if (event.key === 'Escape') setTyping(false);
            }}
          />
          <button type="button" onClick={add}>
            Add
          </button>
          {invalid ? (
            <span role="alert">
              A method is letters, digits and the characters ! # $ % &amp; &apos; * + - . ^ _ ` | ~
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
