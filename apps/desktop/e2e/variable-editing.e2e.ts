import { expect, test, type Page } from '@playwright/test';
import { fieldText, urlBox } from './launch.js';
import { createDialog, createGlobal, withWindow } from './with-window.js';

const dialog = createDialog;
const mark = (page: Page, state: string): ReturnType<Page['locator']> =>
  urlBox(page).locator(`.apic-var[data-state="${state}"]`);

/** Makes a variable the quick way: type its name in the URL and use the notice. */
async function defineGlobal(page: Page, name: string, value: string): Promise<void> {
  await urlBox(page).fill(`{{${name}}}`);
  await page.getByRole('button', { name: `Create variable ${name}` }).click();
  await createGlobal(page, name, value);
}

test('Given resolved, empty and undefined variables in the URL, when drawn and hovered, then each state has its own mark and the card edits the current value', async () => {
  await withWindow(async (_server, page) => {
    await defineGlobal(page, 'host', 'api.test');
    await defineGlobal(page, 'blank', '');
    await urlBox(page).fill('https://{{host}}/{{blank}}/{{nope}}');
    await expect(mark(page, 'resolved')).toHaveCount(1);
    await expect(mark(page, 'empty')).toHaveCount(1);
    await expect(mark(page, 'undefined')).toHaveCount(1);
    const icon = await mark(page, 'undefined').evaluate((element) => getComputedStyle(element, '::before').content);
    expect(icon).not.toBe('none');
    await mark(page, 'resolved').hover();
    const card = page.locator('.apic-var-card');
    await expect(card).toContainText('{{host}}');
    await expect(card).toContainText('api.test');
    await expect(card).toContainText('Scope: global');
    await card.getByRole('textbox', { name: 'Current value host' }).fill('changed.test');
    await card.getByRole('button', { name: 'Save' }).click();
    await urlBox(page).click();
    await page.getByRole('button', { name: 'Variables', exact: true }).click();
    await expect(page.getByLabel('Current value of host')).toHaveValue('changed.test');
  });
});

test('Given {{ and {{$ typed, when completion opens, then variables are offered with scope and value and dynamic names after the dollar', async () => {
  await withWindow(async (_server, page) => {
    await defineGlobal(page, 'token', 'abc123');
    const options = page.locator('.cm-tooltip-autocomplete [role="option"]');
    await urlBox(page).click();
    await urlBox(page).fill('');
    await page.keyboard.type('{{to');
    const option = options.filter({ hasText: 'token' });
    await expect(option).toHaveCount(1);
    await expect(option).toContainText('global');
    // The editor ignores a choice made in the first moments after the list opens.
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await expect.poll(() => fieldText(urlBox(page))).toBe('{{token}}');
    await urlBox(page).fill('');
    await page.keyboard.type('{{$');
    await expect(options.filter({ hasText: '$guid' })).toHaveCount(1);
    await page.keyboard.press('Escape');
  });
});

test('Given the Variables sidebar, when opened, then the names of the request and every variable by scope are listed and a value is edited', async () => {
  await withWindow(async (_server, page) => {
    await defineGlobal(page, 'region', 'eu');
    await urlBox(page).fill('https://x.test/{{region}}/{{other}}');
    await page.getByRole('button', { name: 'Variables', exact: true }).click();
    const panel = page.getByRole('complementary', { name: 'Variables' });
    await expect(panel.getByRole('list', { name: 'Variables in request' })).toContainText('{{other}}');
    await expect(panel.getByRole('list', { name: 'Variables in request' })).toContainText('No value');
    await panel.getByLabel('Current value of region').fill('us');
    await panel.getByRole('button', { name: 'Save region' }).click();
    await panel.getByRole('tab', { name: 'All variables' }).click();
    await expect(panel.getByRole('region', { name: 'Global variables' })).toContainText('region');
    await expect(panel.getByRole('region', { name: 'Global variables' })).toContainText('us');
  });
});

test('Given an empty variable, when Send is chosen, then the warning lists it with a place to set it and the request can be sent anyway', async () => {
  await withWindow(async (server, page) => {
    await defineGlobal(page, 'gap', '');
    await urlBox(page).fill(`${server.baseUrl}/echo/{{gap}}`);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const warning = page.getByRole('dialog', { name: 'Some variables are empty' });
    await expect(warning).toContainText('{{gap}}');
    await warning.getByLabel('Value of gap').fill('filled');
    await warning.getByRole('button', { name: 'Set gap' }).click();
    await warning.getByRole('button', { name: 'Send anyway' }).click();
    await expect(page.getByText(/^\d{3} /).first()).toBeVisible();
    await expect(warning).toBeHidden();
  });
});

test('Given text selected in the URL, when the right-click menu offers Set as variable, then a variable is created and used', async () => {
  await withWindow(async (server, page) => {
    await urlBox(page).fill(`${server.baseUrl}/echo/special`);
    await urlBox(page)
      .locator('.cm-line')
      .evaluate((line) => {
        const text = line.firstChild as Text;
        const at = text.data.indexOf('special');
        const range = document.createRange();
        range.setStart(text, at);
        range.setEnd(text, at + 'special'.length);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      });
    await urlBox(page).click({ button: 'right', position: { x: 40, y: 8 } });
    await page.getByRole('menuitem', { name: 'Set as variable' }).click();
    await expect(dialog(page).getByRole('textbox', { name: 'Value' })).toHaveValue('special');
    await createGlobal(page, 'picked', 'special');
    await urlBox(page).fill(`${server.baseUrl}/echo/{{picked}}`);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText(/"path":\s*"\/echo\/special"/).first()).toBeVisible();
  });
});
