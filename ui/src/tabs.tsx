import type { ReactNode } from 'react';

export interface TabBarProps {
  readonly tabs: readonly { readonly id: string; readonly title: string }[];
  readonly activeId: string;
}

/** The row of open tabs above the workbench. */
export function TabBar({ tabs, activeId }: TabBarProps): ReactNode {
  return (
    <div role="tablist" aria-label="Open requests" style={{ display: 'flex', gap: 'var(--space-1)' }}>
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" aria-selected={tab.id === activeId}>
          {tab.title}
        </button>
      ))}
    </div>
  );
}
