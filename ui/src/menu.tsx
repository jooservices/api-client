import { useState, type ReactNode } from 'react';

export interface ActionItem {
  readonly label: string;
  readonly onSelect: () => void;
  readonly shortcut?: string;
  /** Colours the label (used by the HTTP methods, which always show their name as text too). */
  readonly color?: string;
}

/** A command that exists but is not available yet (it arrives with a later feature). */
export interface DisabledItem {
  readonly label: string;
  readonly disabled: true;
}

export type MenuItem = ActionItem | DisabledItem;

function focusFirst(root: HTMLElement | null): void {
  root?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
}

/** A list of commands; Escape closes it and choosing one closes it too. */
export function Menu({
  label,
  items,
  onClose,
}: {
  readonly label: string;
  readonly items: readonly MenuItem[];
  readonly onClose: () => void;
}): ReactNode {
  return (
    <div
      role="presentation"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div
        ref={focusFirst}
        role="menu"
        aria-label={label}
        style={{
          position: 'absolute',
          zIndex: 10,
          display: 'grid',
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          minWidth: 220,
        }}
      >
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            disabled={'disabled' in item}
            onClick={
              'onSelect' in item
                ? () => {
                    onClose();
                    item.onSelect();
                  }
                : undefined
            }
            style={{ textAlign: 'left', display: 'flex', justifyContent: 'space-between', gap: 'var(--space-4)' }}
          >
            <span style={'color' in item ? { color: item.color, fontWeight: 600 } : undefined}>{item.label}</span>
            {'shortcut' in item ? <span style={{ color: 'var(--color-muted)' }}>{item.shortcut}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A button that opens a menu below it. */
export function MenuButton({
  label,
  items,
  children,
}: {
  readonly label: string;
  readonly items: readonly MenuItem[];
  readonly children: ReactNode;
}): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <span style={{ position: 'relative' }}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {children}
      </button>
      {open ? (
        <Menu
          label={label}
          items={items}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </span>
  );
}
