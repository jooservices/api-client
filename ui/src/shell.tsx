import type { ReactNode } from 'react';

export interface AppShellProps {
  readonly header: ReactNode;
  readonly sidebar: ReactNode;
  readonly workbench: ReactNode;
  readonly footer: ReactNode;
}

const base = { boxSizing: 'border-box' } as const;

/** The four regions of the application window: header, sidebar, workbench and footer. */
export function AppShell({ header, sidebar, workbench, footer }: AppShellProps): ReactNode {
  return (
    <div
      style={{
        ...base,
        display: 'grid',
        height: '100%',
        gridTemplateRows: 'var(--header-height) 1fr var(--footer-height)',
        gridTemplateColumns: 'var(--sidebar-width) 1fr',
        gridTemplateAreas: '"header header" "sidebar workbench" "footer footer"',
      }}
    >
      <header
        style={{ gridArea: 'header', borderBottom: '1px solid var(--color-border)', padding: '0 var(--space-4)' }}
      >
        {header}
      </header>
      <nav
        aria-label="Sidebar"
        style={{
          gridArea: 'sidebar',
          background: 'var(--color-surface)',
          borderRight: '1px solid var(--color-border)',
        }}
      >
        {sidebar}
      </nav>
      <main style={{ gridArea: 'workbench', padding: 'var(--space-4)' }}>{workbench}</main>
      <footer
        style={{
          gridArea: 'footer',
          borderTop: '1px solid var(--color-border)',
          padding: '0 var(--space-4)',
          color: 'var(--color-muted)',
        }}
      >
        {footer}
      </footer>
    </div>
  );
}
