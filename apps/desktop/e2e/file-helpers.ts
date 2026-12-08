import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type ElectronApplication, type Page } from '@playwright/test';
import { launch } from './launch.js';

export async function guestWindow(): Promise<Awaited<ReturnType<typeof launch>>> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

const method = async (page: Page, name: string): Promise<void> => {
  await page.getByRole('button', { name: 'HTTP method' }).click();
  await page.getByRole('menuitem', { name, exact: true }).click();
};

export async function prepare(page: Page, url: string): Promise<void> {
  await method(page, 'POST');
  await page.getByRole('textbox', { name: 'Request URL' }).fill(url);
  await page.getByRole('tab', { name: /^Body/ }).click();
}

export async function send(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('200 OK');
}

/** Makes the next file dialog answer with the given paths, as if the user had chosen them. */
export async function answerDialog(app: ElectronApplication, paths: string[]): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: chosen });
  }, paths);
}

export const tempFile = (name: string, content: Uint8Array | string): string => {
  const path = join(mkdtempSync(join(tmpdir(), 'apic-e2e-file-')), name);
  writeFileSync(path, content);
  return path;
};

/** Turns on "Read files outside the working directory" in Settings (the files of a test live in a temp folder). */
export async function allowOutsideFiles(page: Page): Promise<void> {
  await page.keyboard.press('ControlOrMeta+,');
  const window = page.getByRole('dialog', { name: 'Settings' });
  await window.getByLabel('Read files outside the working directory').check();
  await window.getByRole('button', { name: 'Close' }).click();
  await expect(window).toBeHidden();
}
