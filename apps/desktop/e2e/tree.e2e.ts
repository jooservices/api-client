import { startCorpusServer, type CorpusServer } from '@api-client/testing';
import { expect, test, type Page } from '@playwright/test';
import { exit, guestWindow, launch, urlBox } from './launch.js';

async function send(page: Page, url: string): Promise<void> {
  await urlBox(page).fill(url);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

async function withServer(
  run: (server: CorpusServer, launched: Awaited<ReturnType<typeof launch>>) => Promise<void>,
): Promise<void> {
  const server = await startCorpusServer();
  const launched = await guestWindow();
  try {
    await run(server, launched);
  } finally {
    await server.close();
    await exit(launched.app);
  }
}

const body = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('tabpanel', { name: 'Body' });

const tree = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('tree', { name: 'Response tree' });

test('Given a JSON response, when the Tree view is chosen, then nodes show types and counts and Expand all and Collapse all work', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/json`);
    await expect(page.locator('.cm-content[aria-multiline="true"]')).toContainText('"other"');
    await page.getByRole('tab', { name: 'Tree' }).click();
    await expect(tree(page)).toBeVisible();
    await expect(tree(page).getByRole('treeitem')).toHaveCount(3);
    await expect(tree(page).getByRole('treeitem', { name: /args/ })).toContainText('{1}');
    await expect(tree(page).getByRole('treeitem', { name: /other/ })).toContainText('number');
    await body(page).getByRole('button', { name: 'Expand all' }).click();
    await expect(tree(page).getByRole('treeitem', { name: /foo/ })).toContainText('"bar"');
    await expect(tree(page).getByRole('treeitem')).toHaveCount(4);
    await body(page).getByRole('button', { name: 'Collapse all' }).click();
    await expect(tree(page).getByRole('treeitem')).toHaveCount(1);
    await page.getByRole('button', { name: 'Expand $' }).click();
    await expect(tree(page).getByRole('treeitem')).toHaveCount(3);
  });
});

test('Given a node that is hovered, when Copy JSONPath is used, then the path of the node is copied', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/json`);
    await expect(page.locator('.cm-content[aria-multiline="true"]')).toContainText('"other"');
    await page.getByRole('tab', { name: 'Tree' }).click();
    await body(page).getByRole('button', { name: 'Expand all' }).click();
    await page.evaluate(() => {
      const written: string[] = [];
      (globalThis as { __copied?: string[] }).__copied = written;
      navigator.clipboard.writeText = (text: string) => {
        written.push(text);
        return Promise.resolve();
      };
    });
    const row = tree(page).getByRole('treeitem', { name: /foo/ });
    await row.hover();
    await row.getByRole('button', { name: 'Copy JSONPath of foo' }).click();
    expect(await page.evaluate(() => (globalThis as { __copied?: string[] }).__copied)).toEqual(['$.args.foo']);
    await expect(page.getByText('Copied $.args.foo')).toBeVisible();
    await expect(page.getByRole('button', { name: /Set as variable|Add test/ })).toHaveCount(0);
  });
});

test('Given a body that is not JSON, when the viewer shows it, then the Tree view is not available', async () => {
  await withServer(async (server, { page }) => {
    await send(page, `${server.baseUrl}/fixture/xml`);
    await expect(page.locator('.cm-content[aria-multiline="true"]')).toContainText('<');
    await expect(page.getByRole('tab', { name: 'Tree' })).toBeDisabled();
  });
});

test.describe('large response', () => {
  test.describe.configure({ retries: 2 });

  test('Given a 10 MB JSON response, when the Tree view is chosen, then it opens lazily and stays responsive', async () => {
    await withServer(async (server, { page }) => {
      await send(page, `${server.baseUrl}/fixture/bigjson?mb=10`);
      await expect(page.locator('.cm-lineNumbers')).toBeVisible({ timeout: 60_000 });
      await expect(page.locator('.cm-content[aria-multiline="true"]')).toContainText('"id"', { timeout: 60_000 });
      const started = Date.now();
      await page.getByRole('tab', { name: 'Tree' }).click();
      await expect(tree(page)).toBeVisible({ timeout: 30_000 });
      expect(Date.now() - started).toBeLessThan(10_000);
      expect(await tree(page).getByRole('treeitem').count()).toBeLessThan(60);
      const worst = await page.evaluate(async () => {
        const scroller = document.querySelector<HTMLElement>('[role="tree"]');
        if (scroller === null) throw new Error('No tree');
        const max = scroller.scrollHeight - scroller.clientHeight;
        let last = performance.now();
        let longest = 0;
        for (let step = 1; step <= 30; step++) {
          scroller.scrollTop = (max * step) / 30;
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          longest = Math.max(longest, now - last);
          last = now;
        }
        return longest;
      });
      expect(worst).toBeLessThan(200);
    });
  });
});
