import type { ElectronApplication } from '@playwright/test';

/** Starts recording every request the app makes that is not its own content or the developer tools. */
export async function watchRequests(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ session }) => {
    const seen: string[] = [];
    (globalThis as { __requests?: string[] }).__requests = seen;
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      if (!details.url.startsWith('app://') && !details.url.startsWith('devtools://')) seen.push(details.url);
      callback({});
    });
  });
}

/** The requests recorded since `watchRequests`. */
export function requestsSeen(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => (globalThis as { __requests?: string[] }).__requests ?? []);
}
