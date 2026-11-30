import { expect, type Page } from '@playwright/test';

export const selector = (page: Page): ReturnType<Page['getByRole']> => page.getByRole('group', { name: 'Environment' });

export async function pick(page: Page, name: string): Promise<void> {
  await selector(page).getByRole('button').first().click();
  // A protected environment is listed with its "Protected" badge after the name.
  const option = new RegExp(`^${name}(?:\\s*Protected)?$`);
  await page.getByRole('listbox', { name: 'Environments' }).getByRole('option', { name: option }).click();
}

/** Makes an environment in the sidebar panel and gives it one variable; the editor is left open. */
export async function makeEnvironment(page: Page, name: string, variable: string, value: string): Promise<void> {
  await page.getByRole('tab', { name: 'Environments' }).click();
  const panel = page.getByRole('region', { name: 'Environments' });
  await panel.getByRole('textbox', { name: 'New environment name' }).fill(name);
  await panel.getByRole('button', { name: 'Create environment' }).click();
  const editor = page.getByRole('dialog', { name: `Environment ${name}` });
  await editor.getByRole('button', { name: 'Add variable' }).click();
  await editor.getByRole('textbox', { name: 'Variable 1' }).fill(variable);
  await editor.getByRole('textbox', { name: `Initial value ${variable}` }).fill(value);
  await editor.getByRole('textbox', { name: `Current value ${variable}` }).fill(value);
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor.getByRole('status')).toBeHidden();
}

export async function closeEditor(page: Page): Promise<void> {
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}
