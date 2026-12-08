import { expect, test } from '@playwright/test';

test('la portada responde, está en español y no deja cookies', async ({ page, context }) => {
  const response = await page.goto('/');

  expect(response?.status()).toBe(200);
  expect(await response?.headerValue('set-cookie')).toBeNull();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  expect(await page.evaluate(() => document.cookie)).toBe('');
  expect(await context.cookies()).toEqual([]);
});
