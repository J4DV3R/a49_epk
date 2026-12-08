import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('la portada no tiene fallos de accesibilidad detectables con axe', async ({ page }) => {
  await page.goto('/');
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
});
