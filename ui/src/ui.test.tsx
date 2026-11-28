// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppShell, Dialog, GuestBanner, TabBar, focusInitial } from './index.js';

afterEach(cleanup);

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

describe('TabBar', () => {
  it('Given tabs, when rendered, then only the active one is selected', () => {
    render(
      <TabBar
        tabs={[
          { id: 'a', title: 'A' },
          { id: 'b', title: 'B' },
        ]}
        activeId="b"
      />,
    );
    expect(screen.getByRole('tab', { name: 'A' }).getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('tab', { name: 'B' }).getAttribute('aria-selected')).toBe('true');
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
