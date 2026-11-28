// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppShell } from './index.js';

describe('AppShell', () => {
  it('Given the four regions, when rendered, then header, sidebar, workbench and footer are landmarks with their content', () => {
    render(<AppShell header="H" sidebar="S" workbench="W" footer="F" />);
    expect(screen.getByRole('banner').textContent).toBe('H');
    expect(screen.getByRole('navigation', { name: 'Sidebar' }).textContent).toBe('S');
    expect(screen.getByRole('main').textContent).toBe('W');
    expect(screen.getByRole('contentinfo').textContent).toBe('F');
  });
});
