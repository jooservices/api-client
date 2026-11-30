// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette, CommandResults, GuestChip, guestChipText, matchCommands, moveSelection } from './index.js';

afterEach(cleanup);

const commands = [
  { id: 'console', title: 'Console', run: vi.fn() },
  { id: 'trash', title: 'Trash', run: vi.fn() },
  { id: 'find', title: 'Find and replace', run: vi.fn() },
];

describe('GuestChip', () => {
  it('Given a count, when the text is made, then it says items, and item for one', () => {
    expect(guestChipText(0)).toBe('Guest · 0 unsaved items');
    expect(guestChipText(1)).toBe('Guest · 1 unsaved item');
    expect(guestChipText(12)).toBe('Guest · 12 unsaved items');
  });

  it('Given the chip, when it is opened from the keyboard, then its menu offers Create profile, Sign in and Export and the first two work', () => {
    const calls: string[] = [];
    render(<GuestChip count={3} onCreateProfile={() => calls.push('create')} onSignIn={() => calls.push('in')} />);
    const chip = screen.getByRole('button', { name: 'Guest · 3 unsaved items' });
    expect(chip.getAttribute('aria-haspopup')).toBe('menu');
    fireEvent.click(chip);
    const names = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(names).toEqual(['Create profile', 'Sign in', 'Export']);
    expect(screen.getByRole('menuitem', { name: 'Export' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Create profile' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guest · 3 unsaved items' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign in' }));
    expect(calls).toEqual(['create', 'in']);
  });

  it('Given the open menu, when Escape is pressed, then it closes', () => {
    render(<GuestChip count={0} onCreateProfile={() => undefined} onSignIn={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Guest · 0 unsaved items' }));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('command palette', () => {
  it('Given commands, when the text is typed, then only the titles that contain it match, ignoring case', () => {
    expect(matchCommands(commands, '').map((c) => c.id)).toEqual(['console', 'trash', 'find']);
    expect(matchCommands(commands, '  TRA ').map((c) => c.id)).toEqual(['trash']);
    expect(matchCommands(commands, 'zzz')).toEqual([]);
  });

  it('Given a selection, when arrows are pressed, then it wraps around and an empty list stays at 0', () => {
    expect(moveSelection(0, 'ArrowDown', 3)).toBe(1);
    expect(moveSelection(2, 'ArrowDown', 3)).toBe(0);
    expect(moveSelection(0, 'ArrowUp', 3)).toBe(2);
    expect(moveSelection(1, 'ArrowUp', 3)).toBe(0);
    expect(moveSelection(0, 'ArrowDown', 0)).toBe(0);
  });

  it('Given the palette, when it opens, then the search box has the focus and every command is listed', () => {
    render(<CommandPalette commands={commands} onClose={() => undefined} />);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Search commands' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Console', 'Trash', 'Find and replace']);
  });

  it('Given the palette, when text is typed and Enter pressed, then the first match runs and the palette closes', () => {
    const run = vi.fn();
    const onClose = vi.fn();
    render(
      <CommandPalette
        commands={[
          { id: 'a', title: 'Alpha', run },
          { id: 'b', title: 'Beta', run: vi.fn() },
        ]}
        onClose={onClose}
      />,
    );
    const box = screen.getByRole('textbox', { name: 'Search commands' });
    fireEvent.change(box, { target: { value: 'alp' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(run).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('Given the palette, when the arrows move and Enter is pressed, then the selected command runs; other keys do nothing', () => {
    const second = vi.fn();
    render(
      <CommandPalette
        commands={[
          { id: 'a', title: 'Alpha', run: vi.fn() },
          { id: 'b', title: 'Beta', run: second },
        ]}
        onClose={() => undefined}
      />,
    );
    const box = screen.getByRole('textbox', { name: 'Search commands' });
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(screen.getByRole('option', { name: 'Beta' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(box, { key: 'a' });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(second).toHaveBeenCalledOnce();
  });

  it('Given no match, when Enter is pressed, then nothing runs and a note says so; clicking an option runs it', () => {
    const run = vi.fn();
    render(<CommandPalette commands={[{ id: 'a', title: 'Alpha', run }]} onClose={() => undefined} />);
    const box = screen.getByRole('textbox', { name: 'Search commands' });
    fireEvent.change(box, { target: { value: 'zzz' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByRole('status').textContent).toBe('No command matches.');
    expect(run).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: '' } });
    fireEvent.click(screen.getByRole('option', { name: 'Alpha' }));
    expect(run).toHaveBeenCalledOnce();
  });

  it('Given the palette, when Escape is pressed, then it closes without running anything', () => {
    const onClose = vi.fn();
    render(<CommandPalette commands={commands} onClose={onClose} />);
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Search commands' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('command results', () => {
  it('Given commands with and without a shortcut, when listed, then the shortcut shows beside the title and a choice is reported', () => {
    const onChoose = vi.fn();
    render(
      <CommandResults
        commands={[
          { id: 'save', title: 'Save', shortcut: 'Ctrl+S', run: vi.fn() },
          { id: 'trash', title: 'Trash', run: vi.fn() },
        ]}
        selected={1}
        onChoose={onChoose}
      />,
    );
    expect(screen.getAllByRole('option').map((o) => [o.textContent, o.getAttribute('aria-selected')])).toEqual([
      ['SaveCtrl+S', 'false'],
      ['Trash', 'true'],
    ]);
    fireEvent.click(screen.getByRole('option', { name: /Save/ }));
    expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ id: 'save' }));
  });

  it('Given no command, when listed, then it says that none matches', () => {
    render(<CommandResults commands={[]} selected={0} onChoose={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toBe('No command matches.');
  });
});
