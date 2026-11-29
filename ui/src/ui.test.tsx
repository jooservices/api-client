// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AppShell,
  Dialog,
  GuestBanner,
  Menu,
  MenuButton,
  Resizer,
  Tabs,
  focusInitial,
  methodColor,
  type TabView,
} from './index.js';

afterEach(cleanup);

function parentOf(node: HTMLElement): HTMLElement {
  if (node.parentElement === null) throw new Error('No parent');
  return node.parentElement;
}

function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`No item at ${String(index)}`);
  return item;
}

describe('AppShell', () => {
  it('Given the four regions, when rendered, then header, sidebar, workbench and footer are landmarks with their content', () => {
    render(<AppShell header="H" sidebar="S" workbench="W" footer="F" />);
    expect(screen.getByRole('banner').textContent).toBe('H');
    expect(screen.getByRole('navigation', { name: 'Sidebar' }).textContent).toBe('S');
    expect(screen.getByRole('main').textContent).toBe('W');
    expect(screen.getByRole('contentinfo').textContent).toBe('F');
  });
});

describe('GuestBanner', () => {
  it('Given the banner, when its buttons are clicked, then each callback runs', () => {
    const calls: string[] = [];
    render(
      <GuestBanner
        onSignIn={() => calls.push('in')}
        onCreateProfile={() => calls.push('create')}
        onCollapse={() => calls.push('collapse')}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create profile' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide the guest banner' }));
    expect(calls).toEqual(['in', 'create', 'collapse']);
  });
});

describe('Dialog', () => {
  it('Given a dialog with a marked element, when it opens, then that element has the focus; Escape calls onEscape', () => {
    const onEscape = vi.fn();
    render(
      <Dialog title="T" onEscape={onEscape}>
        <button type="button">first</button>
        <button type="button" data-autofocus>
          safe
        </button>
      </Dialog>,
    );
    expect(document.activeElement?.textContent).toBe('safe');
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'T' }), { key: 'Escape' });
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'T' }), { key: 'a' });
    expect(onEscape).toHaveBeenCalledOnce();
  });

  it('Given a dialog without a marked element, when it opens, then the first enabled button has the focus', () => {
    render(
      <Dialog title="T" onEscape={() => undefined}>
        <button type="button" disabled>
          off
        </button>
        <button type="button">on</button>
      </Dialog>,
    );
    expect(document.activeElement?.textContent).toBe('on');
  });

  it('Given a dialog without buttons or no element at all, when focusing, then nothing happens and nothing throws', () => {
    render(
      <Dialog title="T" onEscape={() => undefined}>
        text
      </Dialog>,
    );
    expect(() => {
      focusInitial(null);
    }).not.toThrow();
  });
});

const tab = (id: string, extra: Partial<TabView> = {}): TabView => ({
  id,
  title: `Title ${id}`,
  method: 'GET',
  preview: false,
  dirty: false,
  conflict: false,
  ...extra,
});

function tabs(overrides: Partial<Parameters<typeof Tabs>[0]> = {}): ReturnType<typeof Tabs> {
  return (
    <Tabs
      tabs={[
        tab('a'),
        tab('b', { method: 'POST', preview: true, dirty: true, conflict: true }),
        tab('c', { method: 'ODD' }),
      ]}
      activeId="b"
      compact={false}
      onSelect={() => undefined}
      onNew={() => undefined}
      onClose={() => undefined}
      onReorder={() => undefined}
      overflowItems={[{ label: 'Close All', onSelect: () => undefined }]}
      contextItems={(id) => [{ label: `Duplicate ${id}`, onSelect: () => undefined, shortcut: 'Ctrl+D' }]}
      {...overrides}
    />
  );
}

describe('Tabs', () => {
  it('Given tabs, when rendered, then they follow the tabs pattern with one selected, roving focus, markers and method badges', () => {
    render(tabs());
    expect(screen.getByRole('tablist', { name: 'Open requests' })).toBeTruthy();
    const selected = screen.getByRole('tab', { name: /Title b/ });
    expect(selected.getAttribute('aria-selected')).toBe('true');
    expect(selected.tabIndex).toBe(0);
    expect(screen.getByRole('tab', { name: /Title a/ }).tabIndex).toBe(-1);
    expect(screen.getByRole('img', { name: 'Unsaved changes' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Changed elsewhere' })).toBeTruthy();
    expect(screen.getByText('POST').getAttribute('data-method')).toBe('POST');
    expect(methodColor('GET')).not.toBe(methodColor('POST'));
    expect(methodColor('ODD')).toBe('var(--color-muted)');
  });

  it('Given the arrow, Home and End keys, when pressed on a tab, then the neighbouring tab is selected; other keys do nothing', () => {
    const onSelect = vi.fn<(id: string) => void>();
    render(tabs({ onSelect }));
    const middle = screen.getByRole('tab', { name: /Title b/ });
    fireEvent.keyDown(middle, { key: 'ArrowRight' });
    fireEvent.keyDown(middle, { key: 'ArrowLeft' });
    fireEvent.keyDown(middle, { key: 'Home' });
    fireEvent.keyDown(middle, { key: 'End' });
    fireEvent.keyDown(middle, { key: 'x' });
    expect(onSelect.mock.calls.map((call: unknown[]) => call[0])).toEqual(['c', 'a', 'a', 'c']);
  });

  it('Given the buttons, when clicked, then select, close and new report the right tab', () => {
    const onSelect = vi.fn<(id: string) => void>();
    const onClose = vi.fn();
    const onNew = vi.fn();
    render(tabs({ onSelect, onClose, onNew }));
    fireEvent.click(screen.getByRole('tab', { name: /Title a/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Close Title a' }));
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    expect(onSelect).toHaveBeenCalledWith('a');
    expect(onClose).toHaveBeenCalledWith('a');
    expect(onNew).toHaveBeenCalledOnce();
  });

  it('Given a drag from one tab to another, when dropped, then the reorder is reported; a drop without a drag is ignored', () => {
    const onReorder = vi.fn();
    render(tabs({ onReorder }));
    const rows = screen.getAllByRole('tab').map((node) => parentOf(node));
    fireEvent.drop(at(rows, 2));
    fireEvent.dragStart(at(rows, 0));
    fireEvent.dragOver(at(rows, 2));
    fireEvent.drop(at(rows, 2));
    expect(onReorder).toHaveBeenCalledOnce();
    expect(onReorder).toHaveBeenCalledWith('a', 'c');
  });

  it('Given a right click on a tab, when the context menu opens, then it lists the actions and Escape closes it', () => {
    render(tabs());
    fireEvent.contextMenu(screen.getByRole('tab', { name: /Title a/ }));
    expect(screen.getByRole('menuitem', { name: /Duplicate a/ })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Given the overflow button, when opened and an item chosen, then the item runs and the menu closes', () => {
    const onSelect = vi.fn<() => void>();
    render(tabs({ overflowItems: [{ label: 'Close All', onSelect }] }));
    fireEvent.click(screen.getByRole('button', { name: 'Tab actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close All' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Given a narrow window, when tabs are compact, then they are a dropdown with the unsaved state and no tab row', () => {
    const onSelect = vi.fn<(id: string) => void>();
    const onNew = vi.fn();
    render(tabs({ compact: true, onSelect, onNew }));
    expect(screen.queryByRole('tablist')).toBeNull();
    const select = screen.getByRole('combobox', { name: 'Open tabs' });
    expect(select instanceof HTMLSelectElement ? select.value : '').toBe('b');
    expect(screen.getByRole('option', { name: 'POST Title b (unsaved)' })).toBeTruthy();
    fireEvent.change(select, { target: { value: 'c' } });
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    expect(onSelect).toHaveBeenCalledWith('c');
    expect(onNew).toHaveBeenCalledOnce();
  });

  it('Given no active tab in compact mode, when rendered, then the dropdown is empty', () => {
    render(tabs({ compact: true, tabs: [], activeId: undefined }));
    expect(screen.getByRole('combobox')).toHaveProperty('value', '');
  });
});

describe('Menu', () => {
  it('Given disabled items and shortcuts, when rendered, then disabled items cannot be chosen and shortcuts show', () => {
    render(
      <Menu
        label="M"
        onClose={() => undefined}
        items={[
          { label: 'On', onSelect: () => undefined, shortcut: 'Ctrl+O' },
          { label: 'Off', disabled: true },
        ]}
      />,
    );
    expect(screen.getByRole('menuitem', { name: 'Off' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Ctrl+O')).toBeTruthy();
    expect(document.activeElement?.textContent).toContain('On');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'a' });
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('Given a menu button, when clicked twice, then it opens and closes the menu', () => {
    render(
      <MenuButton label="Profile menu" items={[{ label: 'X', onSelect: () => undefined }]}>
        P
      </MenuButton>,
    );
    const button = screen.getByRole('button', { name: 'Profile menu' });
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('Resizer and the shell panes', () => {
  it('Given the arrow keys, when pressed on a divider, then the size changes by a step in the right direction', () => {
    const onResize = vi.fn<(delta: number) => void>();
    render(<Resizer label="R" value={100} min={0} max={200} onResize={onResize} direction={-1} />);
    const separator = screen.getByRole('slider', { name: 'R' });
    fireEvent.keyDown(separator, { key: 'ArrowRight' });
    fireEvent.keyDown(separator, { key: 'ArrowLeft' });
    fireEvent.keyDown(separator, { key: 'Enter' });
    expect(onResize.mock.calls.map((call: unknown[]) => call[0])).toEqual([-16, 16]);
    expect(separator.getAttribute('aria-valuenow')).toBe('100');
  });

  it('Given a pointer drag, when the pointer moves and is released, then each move reports its delta and listening stops', () => {
    const onResize = vi.fn<(delta: number) => void>();
    render(<Resizer label="R" value={100} min={0} max={200} onResize={onResize} direction={1} />);
    fireEvent.pointerDown(screen.getByRole('slider'), { clientX: 10 });
    fireEvent(window, new MouseEvent('pointermove', { clientX: 30 }));
    fireEvent(window, new MouseEvent('pointermove', { clientX: 25 }));
    fireEvent(window, new MouseEvent('pointerup'));
    fireEvent(window, new MouseEvent('pointermove', { clientX: 99 }));
    expect(onResize.mock.calls.map((call: unknown[]) => call[0])).toEqual([20, -5]);
  });

  it('Given the shell with resize callbacks, when the dividers are used, then the callbacks get the deltas', () => {
    const left = vi.fn();
    const right = vi.fn();
    render(
      <AppShell header="H" sidebar="S" workbench="W" rail="R" footer="F" onResizeSidebar={left} onResizeRail={right} />,
    );
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Resize the sidebar' }), { key: 'ArrowRight' });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Resize the right rail' }), { key: 'ArrowRight' });
    expect(left).toHaveBeenCalledWith(16);
    expect(right).toHaveBeenCalledWith(-16);
    expect(screen.getByRole('complementary', { name: 'Right rail' }).textContent).toBe('R');
  });

  it('Given a shell without callbacks, when a divider is used, then nothing throws', () => {
    render(<AppShell header="H" sidebar="S" workbench="W" footer="F" />);
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Resize the sidebar' }), { key: 'ArrowRight' });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Resize the right rail' }), { key: 'ArrowRight' });
    expect(screen.getByRole('main').textContent).toBe('W');
  });
});
