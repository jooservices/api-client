// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ShortcutHintsProvider, commandTitle, useCommandTitle } from './index.js';

afterEach(cleanup);

function Save(): ReturnType<typeof ShortcutHintsProvider> {
  return (
    <button type="button" title={useCommandTitle('saveRequest', 'Save')}>
      Save
    </button>
  );
}

describe('shortcut hints', () => {
  it('Given a command with a shortcut, when its title is built, then it names the button and the shortcut', () => {
    expect(commandTitle(new Map([['saveRequest', 'Ctrl+S']]), 'saveRequest', 'Save')).toBe('Save (Ctrl+S)');
  });

  it('Given a command without a shortcut, when its title is built, then there is no tooltip', () => {
    expect(commandTitle(new Map(), 'saveRequest', 'Save')).toBeUndefined();
  });

  it('Given a provider, when a button asks for its title, then it gets the shortcut of the registry', () => {
    render(
      <ShortcutHintsProvider hints={new Map([['saveRequest', 'Cmd+S']])}>
        <Save />
      </ShortcutHintsProvider>,
    );
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('title')).toBe('Save (Cmd+S)');
  });

  it('Given no provider, when a button asks for its title, then it has none', () => {
    render(<Save />);
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('title')).toBeNull();
  });
});
