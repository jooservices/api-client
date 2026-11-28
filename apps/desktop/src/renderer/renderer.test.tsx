// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './app.js';

const reply = { ok: true as const, value: { app: '1.2.3', electron: 'e', node: 'n', chromium: 'c', sqlite: 's' } };

describe('App', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.resetModules();
  });

  it('Given the shell, when the version arrives over ipc, then the footer shows it', async () => {
    render(<App invoke={() => Promise.resolve(reply)} />);
    expect(screen.getByRole('banner').textContent).toBe('API Client');
    await waitFor(() => {
      expect(screen.getByRole('contentinfo').textContent).toBe('Version 1.2.3');
    });
  });

  it('Given the shell before the version arrives, when rendered, then the footer is empty', () => {
    render(<App invoke={() => new Promise(() => undefined)} />);
    expect(screen.getByRole('contentinfo').textContent).toBe('');
  });

  it('Given a root element, when the entry runs, then the app is mounted into it', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    window.apiClient = () => Promise.resolve(reply);
    await import('./main.js');
    await waitFor(() => {
      expect(document.querySelector('footer')?.textContent).toBe('Version 1.2.3');
    });
  });

  it('Given no root element, when the entry runs, then nothing is mounted and nothing throws', async () => {
    window.apiClient = () => Promise.resolve(reply);
    await import('./main.js');
    expect(document.querySelector('footer')).toBeNull();
  });
});
