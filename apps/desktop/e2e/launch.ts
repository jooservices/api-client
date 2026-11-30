import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { packagedExecutable } from './packaged.js';

export interface Launched {
  readonly app: ElectronApplication;
  readonly page: Page;
  readonly databasePath: string;
  readonly userData: string;
}

/** Starts the packaged end-to-end build with its own user data folder and database (unless given). */
export async function launch(existing?: { userData: string; databasePath: string }): Promise<Launched> {
  const userData = existing?.userData ?? mkdtempSync(join(tmpdir(), 'apic-e2e-'));
  const databasePath = existing?.databasePath ?? join(userData, 'api-client.db');
  const app = await electron.launch({
    executablePath: packagedExecutable('release-e2e'),
    args: [`--user-data-dir=${userData}`],
    env: { ...process.env, APICLIENT_DB: databasePath },
  });
  const page = await app.firstWindow();
  await page.waitForSelector('main, [role="dialog"]');
  running.add(app);
  app.on('close', () => running.delete(app));
  return { app, page, databasePath, userData };
}

const running = new Set<ElectronApplication>();

/** Kills every app a test left running, so a failed test does not wait for the worker teardown. */
export async function killAll(): Promise<void> {
  await Promise.all(
    [...running].map((app) =>
      app
        .evaluate(({ app: electronApp }) => {
          electronApp.exit(0);
        })
        .catch(() => undefined),
    ),
  );
}

/** Ends the app without close events (a guest session would otherwise ask what to do with itself). */
export async function exit(app: ElectronApplication): Promise<void> {
  const closed = app.waitForEvent('close');
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0);
  });
  await closed;
}

/** Starts a guest session and kills the app so that the session is left behind, as after a crash. */
export async function crashWithGuestSession(): Promise<Launched> {
  const first = await launch();
  await first.page.getByRole('button', { name: 'Continue as guest' }).click();
  await first.page.getByRole('tab', { name: 'Untitled Request' }).waitFor();
  const exited = first.app.waitForEvent('close');
  // process.crash() ends the main process abruptly on every operating system, without any close event.
  await first.app
    .evaluate(() => {
      process.crash();
    })
    .catch(() => undefined);
  await exited;
  return first;
}

/** A window with a guest session and one empty request tab. */
export async function guestWindow(): Promise<Launched> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

export const urlBox = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('textbox', { name: 'Request URL' });

/** The text of a single-line editor field (URL, key, value), without its placeholder. */
export const fieldText = (field: ReturnType<Page['getByRole']>): Promise<string> =>
  field.evaluate((element) =>
    [...element.querySelectorAll('.cm-line')]
      .map((line) =>
        [...line.childNodes]
          .filter((node) => !(node instanceof HTMLElement && node.classList.contains('cm-placeholder')))
          .map((node) => node.textContent)
          .join(''),
      )
      .join('\n'),
  );

/**
 * Chooses Discard in the close dialog of a guest session and waits for the app to quit. The click itself starts the
 * quit, so Playwright may report the page as closed before the click is acknowledged: that is the expected outcome.
 */
export async function discardAndQuit(app: ElectronApplication, page: Page): Promise<void> {
  const closed = app.waitForEvent('close');
  await page
    .getByRole('button', { name: 'Discard' })
    .click()
    .catch(() => undefined);
  await closed;
}

/** Starts the app, continues as a guest and waits for the first request tab. */
export async function launchGuest(): Promise<Launched> {
  const launched = await launch();
  await launched.page.getByRole('button', { name: 'Continue as guest' }).click();
  await launched.page.getByRole('tab', { name: /Untitled Request/ }).waitFor();
  return launched;
}

/** Whether the OS keychain works on this machine (a bare Linux session has none without a keyring). */
export async function keychainAvailable(app: ElectronApplication): Promise<boolean> {
  return app.evaluate(({ safeStorage }) => safeStorage.isAsyncEncryptionAvailable());
}
