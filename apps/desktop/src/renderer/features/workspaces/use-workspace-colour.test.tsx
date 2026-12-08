// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { WORKSPACE_COLOUR_PROPERTY, useWorkspaceColour } from './use-workspace-colour.js';

const shown = (): string => document.documentElement.style.getPropertyValue(WORKSPACE_COLOUR_PROPERTY);

describe('useWorkspaceColour', () => {
  afterEach(() => {
    cleanup();
  });

  it('Given a workspace colour, when it is shown and changed, then the property follows it', () => {
    const { rerender } = renderHook(
      ({ colour }) => {
        useWorkspaceColour(colour);
      },
      { initialProps: { colour: '#ff0000' } },
    );
    expect(shown()).toBe('#ff0000');
    rerender({ colour: '#00ff00' });
    expect(shown()).toBe('#00ff00');
  });

  it('Given a workspace without a colour, when it is shown, then no property is set', () => {
    renderHook(() => {
      useWorkspaceColour(undefined);
    });
    expect(shown()).toBe('');
  });

  it('Given a colour, when the workspace is left, then the property is removed', () => {
    const { unmount } = renderHook(() => {
      useWorkspaceColour('#ff0000');
    });
    expect(shown()).toBe('#ff0000');
    unmount();
    expect(shown()).toBe('');
  });
});
