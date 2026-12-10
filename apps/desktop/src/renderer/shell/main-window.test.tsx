// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setCompactViewport } from '../../../../../tests/vitest.setup.js';
import type { ConsoleApi } from '../features/console/api.js';
import { defaultShortcuts } from './use-shortcuts.js';
import { MainWindow } from './main-window.js';
import type { ElementRef } from './tab-store.js';
import { setField } from '../test-support/fields.js';

afterEach(() => {
  cleanup();
  setCompactViewport(false);
});

const elements: readonly ElementRef[] = [
  { elementId: 'e1', title: 'List users', method: 'GET' },
  { elementId: 'e2', title: 'Create user', method: 'POST' },
];

const docTabs = (): HTMLElement[] =>
  within(screen.getByRole('tablist', { name: 'Open requests' })).queryAllByRole('tab');
function first<T>(items: readonly T[], index = 0): T {
  const item = items[index];
  if (item === undefined) throw new Error('Missing item');
  return item;
}
const press = (init: KeyboardEventInit): void => {
  fireEvent.keyDown(window, init);
};
const choose = (button: string | RegExp, item: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name: button }));
  fireEvent.click(screen.getByRole('menuitem', { name: item }));
};
const type = (text: string): void => {
  setField(screen.getByRole('textbox', { name: 'Request URL' }), text);
};

describe('layout', () => {
  it('Given the main window, when rendered, then it has the header controls, sidebar, workbench, right rail and footer', () => {
    render(<MainWindow banner={<span>BANNER</span>} />);
    for (const name of ['Back', 'Forward', 'Home', /Workspace switcher/, 'Profile menu', 'Settings menu']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.getByRole('searchbox', { name: 'Search' })).toBeTruthy();
    expect(screen.getByText('BANNER')).toBeTruthy();
    expect(within(screen.getByRole('tablist', { name: 'Element types' })).getAllByRole('tab')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'More element types' })).toBeTruthy();
    expect(screen.getByRole('main')).toBeTruthy();
    expect(screen.getByRole('complementary', { name: 'Right rail' })).toBeTruthy();
    expect(screen.getByRole('contentinfo').textContent).toContain('Guest session');
    expect(screen.getByRole('button', { name: 'Toggle the sidebar' })).toBeTruthy();
  });

  it('Given the workspaces of the profile, when given to the window, then they show below the open tab', () => {
    render(<MainWindow banner={null} workspaces={<p>Workspaces here</p>} />);
    expect(screen.getByText('Workspaces here')).toBeTruthy();
  });

  it('Given the search box and the profile and settings menus, when used, then they open without errors', () => {
    render(<MainWindow banner={null} />);
    fireEvent.focus(screen.getByRole('searchbox', { name: 'Search' }));
    fireEvent.click(screen.getByRole('button', { name: 'Profile menu' }));
    expect(screen.getByRole('menuitem', { name: 'Sign in' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Settings menu' }));
    expect(screen.getAllByRole('menu')).toHaveLength(2);
  });

  it('Given the element types, when another type or More is chosen, then its panel shows; an empty panel says so', () => {
    render(<MainWindow banner={null} />);
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(screen.getByRole('tabpanel', { name: 'History' }).textContent).toContain('Nothing here yet.');
    choose('More element types', 'Flows');
    expect(screen.getByRole('tabpanel', { name: 'Flows' })).toBeTruthy();
  });

  it('Given the sidebar toggle, when pressed twice, then the sidebar hides and returns', () => {
    render(<MainWindow banner={null} />);
    const toggle = screen.getByRole('button', { name: 'Toggle the sidebar' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('tablist', { name: 'Element types' })).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByRole('tablist', { name: 'Element types' })).toBeTruthy();
  });

  it('Given the dividers, when moved by keyboard, then the sizes change within their limits', () => {
    render(<MainWindow banner={null} />);
    const sidebar = screen.getByRole('slider', { name: 'Resize the sidebar' });
    fireEvent.keyDown(sidebar, { key: 'ArrowRight' });
    expect(sidebar.getAttribute('aria-valuenow')).toBe('296');
    for (let i = 0; i < 40; i += 1) fireEvent.keyDown(sidebar, { key: 'ArrowLeft' });
    expect(sidebar.getAttribute('aria-valuenow')).toBe('160');
    const rail = screen.getByRole('slider', { name: 'Resize the right rail' });
    fireEvent.keyDown(rail, { key: 'ArrowLeft' });
    expect(rail.getAttribute('aria-valuenow')).toBe('64');
  });
});

describe('the Code panel in the right rail', () => {
  it('Given a source of snippets, when the Code button is pressed, then the rail is made wide and the panel shows the open request', async () => {
    const code = {
      api: {
        targets: () =>
          Promise.resolve([{ id: 'curl:cURL', language: 'curl', variant: 'cURL', label: 'cURL', syntax: 'x' }]),
        state: () =>
          Promise.resolve({
            target: 'curl:cURL',
            settings: {
              indentType: 'space' as const,
              indentCount: 2,
              trimBody: true,
              followRedirects: true,
              timeoutMs: 0,
              includeCookies: true,
            },
          }),
        remember: () => Promise.resolve(),
        generate: () => Promise.resolve({ ok: true as const, text: 'curl-snippet' }),
      },
    };
    render(<MainWindow banner={null} code={code} />);
    const rail = screen.getByRole('slider', { name: 'Resize the right rail' });
    expect(rail.getAttribute('aria-valuenow')).toBe('48');
    fireEvent.click(screen.getByRole('button', { name: 'Code' }));
    expect(rail.getAttribute('aria-valuenow')).toBe('320');
    expect(await screen.findByText('curl-snippet')).toBeTruthy();
  });
});

describe('tabs', () => {
  it('Given the window, when it opens, then one new request tab is active; + and Ctrl+T open more', () => {
    render(<MainWindow banner={null} />);
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    press({ key: 't', ctrlKey: true });
    press({ key: 'x', ctrlKey: true });
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(3);
  });

  it('Given macOS, when Cmd+T is pressed, then a tab opens and Ctrl+T does nothing', () => {
    render(<MainWindow banner={null} shortcuts={defaultShortcuts(true)} />);
    press({ key: 't', metaKey: true });
    press({ key: 't', ctrlKey: true });
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(2);
  });

  it('Given sidebar items, when one is clicked, then it opens in the italic preview tab and the next click replaces it', () => {
    render(<MainWindow banner={null} elements={elements} />);
    fireEvent.click(screen.getByRole('button', { name: /GET List users/ }));
    const preview = screen.getByRole('tab', { name: /List users/ });
    expect(preview.parentElement?.style.fontStyle).toBe('italic');
    fireEvent.click(screen.getByRole('button', { name: /POST Create user/ }));
    expect(screen.queryByRole('tab', { name: /List users/ })).toBeNull();
    expect(screen.getByRole('tab', { name: /Create user/ })).toBeTruthy();
  });

  it('Given a preview tab, when the URL is edited, then the tab is permanent with the unsaved marker', () => {
    render(<MainWindow banner={null} elements={elements} />);
    fireEvent.click(screen.getByRole('button', { name: /GET List users/ }));
    type('https://example.test');
    expect(screen.getByRole('img', { name: 'Unsaved changes' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /POST Create user/ }));
    expect(screen.getAllByRole('tab', { name: /user/ })).toHaveLength(2);
  });

  it("Given a tab with unsaved edits, when it is closed, then Save, Don't save and Cancel are offered", () => {
    render(<MainWindow banner={null} />);
    type('x');
    fireEvent.click(screen.getByRole('button', { name: 'Close Untitled Request' }));
    const question = screen.getByRole('dialog', { name: 'Save changes to Untitled Request?' });
    expect(document.activeElement?.textContent).toBe('Cancel');
    fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close Untitled Request' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close Untitled Request' }));
    fireEvent.click(screen.getByRole('button', { name: "Don't save" }));
    expect(screen.queryByRole('tab', { name: /Untitled Request/ })).toBeNull();
  });

  it('Given unsaved edits, when Save is chosen, then the tab closes and can be reopened with Ctrl+Shift+T', () => {
    render(<MainWindow banner={null} />);
    type('x');
    fireEvent.click(screen.getByRole('button', { name: 'Close Untitled Request' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(docTabs()).toHaveLength(0);
    press({ key: 't', ctrlKey: true, shiftKey: true });
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(1);
  });

  it('Given Ctrl+W and Ctrl+Alt+W, when pressed, then the active tab closes, with the question unless forced', () => {
    render(<MainWindow banner={null} />);
    press({ key: 'w', ctrlKey: true });
    expect(docTabs()).toHaveLength(0);
    press({ key: 'w', ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    type('x');
    press({ key: 'w', ctrlKey: true, altKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(docTabs()).toHaveLength(0);
  });

  it('Given the overflow menu, when its items are used, then Duplicate, Close, Force Close, Close All but Selected, Close All and Force Close All work', () => {
    render(<MainWindow banner={null} />);
    choose('Tab actions', 'Duplicate');
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(2);
    choose('Tab actions', 'Close All but Selected');
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(1);
    choose('Tab actions', /^Close Ctrl\+W$/);
    expect(docTabs()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Tab actions' }));
    expect(screen.getAllByRole('menuitem', { name: 'Reopen Untitled Request' })).toHaveLength(2);
    fireEvent.click(first(screen.getAllByRole('menuitem', { name: 'Reopen Untitled Request' })));
    choose('Tab actions', 'Close All');
    expect(docTabs()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    type('x');
    choose('Tab actions', /^Force Close Ctrl\+Alt\+W$/);
    expect(docTabs()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    type('x');
    choose('Tab actions', 'Force Close All');
    expect(docTabs()).toHaveLength(0);
  });

  it('Given the overflow menu with nothing closed, when opened, then Recently Closed Tabs is disabled', () => {
    render(<MainWindow banner={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tab actions' }));
    expect(screen.getByRole('menuitem', { name: 'Recently Closed Tabs' }).hasAttribute('disabled')).toBe(true);
  });

  it('Given the tab context menu, when its items are used, then Duplicate, Close, Close others, Close to the right and Close all work', () => {
    render(<MainWindow banner={null} />);
    for (let i = 0; i < 3; i += 1) fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    const context = (index: number, item: string): void => {
      fireEvent.contextMenu(first(docTabs(), index));
      expect(screen.getByRole('menuitem', { name: 'Copy link' }).hasAttribute('disabled')).toBe(true);
      expect(screen.getByRole('menuitem', { name: 'Reveal in sidebar' }).hasAttribute('disabled')).toBe(true);
      fireEvent.click(screen.getByRole('menuitem', { name: item }));
    };
    context(0, 'Duplicate');
    expect(docTabs()).toHaveLength(5);
    context(0, 'Close to the right');
    expect(docTabs()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    context(0, 'Close others');
    expect(docTabs()).toHaveLength(1);
    context(0, 'Close');
    expect(docTabs()).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    context(0, 'Close all');
    expect(docTabs()).toHaveLength(0);
  });

  it('Given open tabs, when the tab search opens with Ctrl+Shift+A, then typing narrows the list, choosing one selects it and Escape closes it', () => {
    render(<MainWindow banner={null} elements={elements} />);
    fireEvent.click(screen.getByRole('button', { name: /GET List users/ }));
    type('x');
    fireEvent.click(screen.getByRole('button', { name: /POST Create user/ }));
    press({ key: 'a', ctrlKey: true, shiftKey: true });
    const search = screen.getByRole('searchbox', { name: 'Search open tabs' });
    expect(within(screen.getByRole('list', { name: 'Matching tabs' })).getAllByRole('listitem')).toHaveLength(3);
    fireEvent.change(search, { target: { value: 'list' } });
    const matches = within(screen.getByRole('list', { name: 'Matching tabs' })).getAllByRole('button');
    expect(matches).toHaveLength(1);
    fireEvent.click(first(matches, 0));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('tab', { name: /List users/ }).getAttribute('aria-selected')).toBe('true');
    press({ key: 'a', ctrlKey: true, shiftKey: true });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Given three tabs, when the first is dragged onto the last, then the order changes', () => {
    render(<MainWindow banner={null} elements={elements} />);
    fireEvent.click(screen.getByRole('button', { name: /GET List users/ }));
    type('x');
    fireEvent.click(screen.getByRole('button', { name: /POST Create user/ }));
    const before = docTabs().map((tab) => tab.textContent);
    const row = (index: number): HTMLElement => first(docTabs(), index).parentElement ?? first(docTabs());
    fireEvent.dragStart(row(0));
    fireEvent.drop(row(2));
    const after = docTabs().map((tab) => tab.textContent);
    expect(after).not.toEqual(before);
    expect(after.at(-1)).toBe(before[0]);
  });

  it('Given a narrow window, when the width crosses the limit, then the tab row becomes a dropdown and back', () => {
    render(<MainWindow banner={null} />);
    expect(screen.getByRole('tablist', { name: 'Open requests' })).toBeTruthy();
    act(() => {
      setCompactViewport(true);
    });
    expect(screen.queryByRole('tablist', { name: 'Open requests' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Open tabs' })).toBeTruthy();
    act(() => {
      setCompactViewport(false);
    });
    expect(screen.getByRole('tablist', { name: 'Open requests' })).toBeTruthy();
  });

  it('Given 50 open tabs, when switching between them, then each switch renders quickly', () => {
    render(<MainWindow banner={null} />);
    for (let i = 0; i < 49; i += 1) fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    const tabs = docTabs();
    expect(tabs).toHaveLength(50);
    const started = performance.now();
    for (const tab of tabs) fireEvent.click(tab);
    expect((performance.now() - started) / tabs.length).toBeLessThan(100);
  });
});

describe('conflicts', () => {
  it('Given an element changed elsewhere, when its tab has unsaved edits, then the conflict marker offers keep mine, take theirs and compare', () => {
    let notify: (elementId: string) => void = () => undefined;
    const stop = vi.fn();
    const subscribe = (listener: (elementId: string) => void): (() => void) => {
      notify = listener;
      return stop;
    };
    const { unmount } = render(<MainWindow banner={null} elements={elements} onExternalChange={subscribe} />);
    fireEvent.click(screen.getByRole('button', { name: /GET List users/ }));
    type('x');
    act(() => {
      notify('e1');
    });
    expect(screen.getByRole('img', { name: 'Changed elsewhere' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    expect(screen.getByRole('region', { name: 'Conflict' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
    expect(screen.queryByRole('region', { name: 'Conflict' })).toBeNull();
    expect(screen.getByRole('img', { name: 'Unsaved changes' })).toBeTruthy();
    act(() => {
      notify('e1');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Take theirs' }));
    expect(screen.queryByRole('img', { name: 'Unsaved changes' })).toBeNull();
    unmount();
    expect(stop).toHaveBeenCalled();
  });
});

describe('requests in tabs', () => {
  it('Given the New button, when HTTP is chosen, then another Untitled Request tab opens; an item of a later phase and Escape open nothing', () => {
    render(<MainWindow banner={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kafka' }));
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'HTTP' }));
    expect(screen.getAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(2);
    expect(screen.queryByRole('dialog', { name: 'New' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'New' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'New' })).toBeNull();
  });

  it('Given a request, when its method and name change, then the tab shows them and each tab keeps its own request', () => {
    render(<MainWindow banner={null} />);
    choose(/HTTP method/, 'POST');
    fireEvent.change(screen.getByRole('textbox', { name: 'Request name' }), { target: { value: 'Create user' } });
    expect(screen.getByRole('tab', { name: /Create user/ }).textContent).toContain('POST');
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    expect(screen.getByRole('button', { name: /HTTP method/ }).textContent).toBe('GET');
    fireEvent.click(screen.getByRole('tab', { name: /Create user/ }));
    expect(screen.getByRole('button', { name: /HTTP method/ }).textContent).toBe('POST');
  });

  it('Given a methods api, when the window opens, then the remembered methods are listed and a new one is sent to the api', async () => {
    const methods = {
      list: vi.fn(() => Promise.resolve(['PURGE'])),
      remember: vi.fn(() => Promise.resolve(['PURGE', 'COPY'])),
    };
    render(<MainWindow banner={null} methods={methods} />);
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    expect(await screen.findByRole('menuitem', { name: 'PURGE' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Type a new method' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New method' }), { target: { value: 'COPY' } });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'New method' }), { key: 'Enter' });
    expect(methods.remember).toHaveBeenCalledWith('COPY');
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    expect(await screen.findByRole('menuitem', { name: 'COPY' })).toBeTruthy();
  });

  it('Given no methods api, when a custom method is typed, then it is kept for the window', () => {
    render(<MainWindow banner={null} />);
    choose(/HTTP method/, 'Type a new method');
    fireEvent.change(screen.getByRole('textbox', { name: 'New method' }), { target: { value: 'LINK' } });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'New method' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: /HTTP method/ }));
    expect(screen.getByRole('menuitem', { name: 'LINK' })).toBeTruthy();
  });
});

describe('console', () => {
  const requestConsole: ConsoleApi = {
    list: () => Promise.resolve({ views: [], dropped: 0 }),
    raw: () => Promise.resolve(undefined),
    clear: () => Promise.resolve(),
  };

  it('Given a window without a console, when rendered, then the Console item is hidden from the footer', () => {
    render(<MainWindow banner={null} />);
    expect(screen.queryByRole('button', { name: 'Console' })).toBeNull();
  });

  it('Given a console, when the Console button of the footer is used, then the drawer opens and closes', async () => {
    render(<MainWindow banner={null} requestConsole={requestConsole} />);
    const button = screen.getByRole('button', { name: 'Console' });
    fireEvent.click(button);
    expect(await screen.findByRole('region', { name: 'Console' })).toBeTruthy();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(screen.queryByRole('region', { name: 'Console' })).toBeNull();
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('button', { name: 'Close the console' }));
    expect(screen.queryByRole('region', { name: 'Console' })).toBeNull();
  });
});
