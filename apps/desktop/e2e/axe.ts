import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const BLOCKED_IMPACTS = new Set(['serious', 'critical']);

/** Runs axe on the current page and fails if any serious or critical accessibility violation exists. */
export async function expectNoSeriousViolations(page: Page, screenName: string): Promise<void> {
  const results = await new AxeBuilder({ page }).setLegacyMode().analyze();
  const blocking = results.violations.filter(
    (violation) => violation.impact !== undefined && violation.impact !== null && BLOCKED_IMPACTS.has(violation.impact),
  );
  const summary = blocking.map((v) => `${v.id} (${String(v.impact)}): ${v.help}`).join('; ');
  expect(blocking, `${screenName}: ${summary}`).toEqual([]);
}
