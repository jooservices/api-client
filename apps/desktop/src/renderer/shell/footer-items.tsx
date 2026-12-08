import {
  CommandPalette,
  MenuButton,
  useCommandTitle,
  useI18n,
  type MenuItem,
  type PaletteCommand,
} from '@api-client/ui';
import type { ReactNode } from 'react';
import type { FooterCommand } from './footer-commands.js';
import { FOOTER_SHORTCUTS } from './palette-commands.js';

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
          <FooterButton key={command.id} command={command} />
        ))}
      {tools.length === 0 ? null : (
        <MenuButton label={t('footer.tools')} items={tools}>
          {t('footer.tools')}
        </MenuButton>
      )}
    </>
  );
}

/** A footer button; its tooltip shows the shortcut of its command when it has one. */
function FooterButton({ command }: { readonly command: FooterCommand }): ReactNode {
  const title = useCommandTitle(FOOTER_SHORTCUTS[command.id] ?? command.id, command.title);
  return (
    <button type="button" title={title} aria-pressed={command.pressed} onClick={command.run}>
      {command.title}
    </button>
  );
}

/** The command palette over the same commands, shown while `open` is true. */
export function PaletteHost({
  open,
  commands,
  onClose,
}: {
  readonly open: boolean;
  readonly commands: readonly PaletteCommand[];
  readonly onClose: () => void;
}): ReactNode {
  if (!open) return null;
  return <CommandPalette commands={commands} onClose={onClose} />;
}
