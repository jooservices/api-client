import { CommandPalette, MenuButton, useI18n, type MenuItem } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { FooterCommand } from './footer-commands.js';

/** The footer buttons and the Tools menu, both built from the same commands as the command palette. */
export function FooterItems({ commands }: { readonly commands: readonly FooterCommand[] }): ReactNode {
  const { t } = useI18n();
  const tools: readonly MenuItem[] = commands
    .filter((command) => command.placement === 'tools')
    .map((command) => ({ label: command.title, onSelect: command.run }));
  return (
    <>
      {commands
        .filter((command) => command.placement === 'footer')
        .map((command) => (
          <button key={command.id} type="button" aria-pressed={command.pressed} onClick={command.run}>
            {command.title}
          </button>
        ))}
      {tools.length === 0 ? null : (
        <MenuButton label={t('footer.tools')} items={tools}>
          {t('footer.tools')}
        </MenuButton>
      )}
    </>
  );
}

/** The command palette over the same commands, shown while `open` is true. */
export function PaletteHost({
  open,
  commands,
  onClose,
}: {
  readonly open: boolean;
  readonly commands: readonly FooterCommand[];
  readonly onClose: () => void;
}): ReactNode {
  if (!open) return null;
  return <CommandPalette commands={commands.map(({ id, title, run }) => ({ id, title, run }))} onClose={onClose} />;
}
