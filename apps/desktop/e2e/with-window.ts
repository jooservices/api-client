import { startCorpusServer, type CorpusServer } from '@api-client/testing';
import { expect, type ElectronApplication, type Page } from '@playwright/test';
import { exit, guestWindow } from './launch.js';

/** Runs a test against a corpus server and a guest window, and closes both afterwards. */
export async function withWindow(
  run: (server: CorpusServer, page: Page, app: ElectronApplication) => Promise<void>,
): Promise<void> {
  const server = await startCorpusServer();
  const { app, page } = await guestWindow();
  try {
    await run(server, page, app);
  } finally {
    await server.close();
    await exit(app);
  }
}

/** The dialog that creates a variable. */
export const createDialog = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('dialog', { name: 'Create variable' });

/** Creates a global variable through the Create variable dialog that is already open. */
export async function createGlobal(page: Page, name: string, value: string): Promise<void> {
  const form = createDialog(page);
  await form.getByRole('textbox', { name: 'Name' }).fill(name);
  await form.getByRole('textbox', { name: 'Value' }).fill(value);
  await form.getByRole('combobox', { name: 'Scope' }).selectOption('global');
  await form.getByRole('button', { name: 'Create' }).click();
  await expect(form).toBeHidden();
}
