import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { useI18n } from './i18n.js';

export interface AppShellProps {
  readonly header: ReactNode;
  readonly sidebar: ReactNode;
  readonly workbench: ReactNode;
  readonly rail?: ReactNode;
  readonly footer: ReactNode;
  readonly sidebarWidth?: number;
  readonly railWidth?: number;
  readonly onResizeSidebar?: (delta: number) => void;
  readonly onResizeRail?: (delta: number) => void;
}

const STEP = 16;

/** A draggable (and keyboard operable) divider between two panes. */
export function Resizer({
  label,
  value,
  min,
  max,
  onResize,
  direction,
}: {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onResize: (delta: number) => void;
  /** 1 when growing the pane to the left of the divider, -1 when it is to the right. */
  readonly direction: 1 | -1;
}): ReactNode {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowLeft') onResize(-STEP * direction);
    if (event.key === 'ArrowRight') onResize(STEP * direction);
  };
  const onPointerDown = (event: PointerEvent): void => {
    let last = event.clientX;
    const move = (next: globalThis.PointerEvent): void => {
      onResize((next.clientX - last) * direction);
      last = next.clientX;
    };
    const stop = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };
  return (
    <div
      role="slider"
      aria-orientation="horizontal"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      style={{ width: 6, cursor: 'col-resize', background: 'var(--color-border)' }}
    />
  );
}

/** Header, left sidebar, workbench, right rail and footer; the sidebar and the rail can be resized. */
export function AppShell({
  header,
  sidebar,
  workbench,
  rail = null,
  footer,
  sidebarWidth = 280,
  railWidth = 48,
  onResizeSidebar = () => undefined,
  onResizeRail = () => undefined,
}: AppShellProps): ReactNode {
  const { t } = useI18n();
  return (
    <div
      style={{
        boxSizing: 'border-box',
        display: 'grid',
        height: '100%',
        gridTemplateRows: 'auto 1fr var(--footer-height)',
        gridTemplateColumns: `${String(sidebarWidth)}px 6px minmax(0, 1fr) 6px ${String(railWidth)}px`,
        gridTemplateAreas:
          '"header header header header header" "sidebar split1 workbench split2 rail" "footer footer footer footer footer"',
      }}
    >
      <header
        style={{
          gridArea: 'header',
          // The colour a workspace sets for itself (--color-workspace) shows here while the workspace is open.
          borderTop: '4px solid var(--color-workspace, transparent)',
          borderBottom: '1px solid var(--color-border)',
          padding: 'var(--space-1) var(--space-4)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 'var(--space-2)',
        }}
      >
        {header}
      </header>
      <nav
        aria-label={t('shell.sidebar')}
        style={{ gridArea: 'sidebar', background: 'var(--color-surface)', overflow: 'auto', overflowWrap: 'anywhere' }}
      >
        {sidebar}
      </nav>
      <div style={{ gridArea: 'split1', display: 'flex' }}>
        <Resizer
          label={t('shell.resizeSidebar')}
          value={sidebarWidth}
          min={160}
          max={560}
          onResize={onResizeSidebar}
          direction={1}
        />
      </div>
      <main style={{ gridArea: 'workbench', padding: 'var(--space-2)', overflow: 'auto', minWidth: 0 }}>
        {workbench}
      </main>
      <div style={{ gridArea: 'split2', display: 'flex' }}>
        <Resizer
          label={t('shell.resizeRail')}
          value={railWidth}
          min={40}
          max={320}
          onResize={onResizeRail}
          direction={-1}
        />
      </div>
      <aside
        aria-label={t('shell.rightRail')}
        style={{ gridArea: 'rail', background: 'var(--color-surface)', overflow: 'auto', overflowWrap: 'anywhere' }}
      >
        {rail}
      </aside>
      <footer
        style={{
          gridArea: 'footer',
          borderTop: '1px solid var(--color-border)',
          padding: '0 var(--space-4)',
          color: 'var(--color-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-2)',
        }}
      >
        {footer}
      </footer>
    </div>
  );
}
