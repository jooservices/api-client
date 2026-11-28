import { expect, it, vi } from 'vitest';

const start = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock('./start.js', () => ({ start }));

it('Given the main entry, when it is loaded, then it starts the application once without blocking', async () => {
  await import('./index.js');
  expect(start).toHaveBeenCalledOnce();
});
