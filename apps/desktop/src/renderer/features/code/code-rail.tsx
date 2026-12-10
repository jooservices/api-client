import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { SnippetApi } from './api.js';
import { CodePanel, type CodePanelProps } from './code-panel.js';

export interface CodeRailProps extends Pick<CodePanelProps, 'request' | 'origin' | 'onOpenLink'> {
  /** The Code panel's source; without it the rail shows only its other content. */
  readonly code: { readonly api: SnippetApi } | undefined;
  /** Called when the panel is opened, so that the rail can be made wide enough for it. */
  readonly onOpen: () => void;
  /** What the rail shows besides the Code panel. */
  readonly children: ReactNode;
}

/** The right sidebar: the Code panel behind its button, above the rest of the rail. */
export function CodeRail({ code, request, origin, onOpenLink, onOpen, children }: CodeRailProps): ReactNode {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (code === undefined) return children;
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) onOpen();
          setOpen(!open);
        }}
      >
        {t('code.title')}
      </button>
      {open ? <CodePanel api={code.api} request={request} origin={origin} onOpenLink={onOpenLink} /> : null}
      {children}
    </>
  );
}
