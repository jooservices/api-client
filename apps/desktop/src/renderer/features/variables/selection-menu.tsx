import { Menu, useI18n, type MenuItem, type SelectionMenuRequest } from '@api-client/ui';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/** Opens the menu of selected text; the extra items come from the field that asked (the URL bar adds its encoders). */
type OpenSelectionMenu = (request: SelectionMenuRequest, extra?: readonly MenuItem[]) => void;

export interface SelectionMenu {
  readonly open: OpenSelectionMenu;
  /** Whether "Set as variable" is part of the menu; a field with nothing else to offer then leaves the default menu. */
  readonly setAsVariable: boolean;
}

const Context = createContext<SelectionMenu | undefined>(undefined);

/** The selected-text menu of the request being edited; undefined outside a request. */
export function useSelectionMenu(): SelectionMenu | undefined {
  return useContext(Context);
}

/** For a field with nothing of its own in the menu: the handler that offers "Set as variable", or none. */
export function useFieldMenu(): ((request: SelectionMenuRequest) => void) | undefined {
  const menu = useSelectionMenu();
  return menu?.setAsVariable === true
    ? (request) => {
        menu.open(request);
      }
    : undefined;
}

interface Open {
  readonly request: SelectionMenuRequest;
  readonly extra: readonly MenuItem[];
}

export interface SelectionMenuHostProps {
  /** Without it "Set as variable" is not offered. */
  readonly onSetAsVariable?: ((text: string) => void) | undefined;
  readonly children: ReactNode;
}

/** The right-click menu of selected text in the fields of a request: "Set as variable", plus what the field adds. */
export function SelectionMenuHost({ onSetAsVariable, children }: SelectionMenuHostProps): ReactNode {
  const { t } = useI18n();
  const [open, setOpen] = useState<Open | undefined>();
  const show = useCallback<OpenSelectionMenu>((request, extra = []) => {
    setOpen({ request, extra });
  }, []);
  const offered = useMemo(
    () => ({ open: show, setAsVariable: onSetAsVariable !== undefined }),
    [onSetAsVariable, show],
  );
  const setItem = (text: string): MenuItem[] =>
    onSetAsVariable === undefined
      ? []
      : [
          {
            label: t('variables.setAsVariable'),
            onSelect: () => {
              onSetAsVariable(text);
            },
          },
        ];
  const items: MenuItem[] = open === undefined ? [] : [...open.extra, ...setItem(open.request.text)];
  return (
    <Context.Provider value={offered}>
      {children}
      {open === undefined ? null : (
        <div style={{ position: 'fixed', left: open.request.x, top: open.request.y, zIndex: 20 }}>
          <Menu
            label={t('request.selectedText')}
            items={items}
            onClose={() => {
              setOpen(undefined);
            }}
          />
        </div>
      )}
    </Context.Provider>
  );
}
