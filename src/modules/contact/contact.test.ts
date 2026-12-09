import { describe, expect, it } from 'vitest';
import { site } from '@core/config/site';
import { publishingProblem } from '@core/seo/guards';
import { contactEmail } from './data';
import moduleDef from './index';

describe('módulo contact', () => {
  it('compone el correo sin guardarlo en site.ts', () => {
    const email = contactEmail();
    expect(email).toMatch(/^[^@]+@[^@]+\.[^@]+$/);
    expect(publishingProblem(JSON.stringify(site))).toBeUndefined();
  });

  it('es visible en español y no en inglés sin textos de la banda', async () => {
    expect(await moduleDef.isVisible({ locale: 'es' })).toBe(true);
    expect(await moduleDef.isVisible({ locale: 'en' })).toBe(false);
  });
});
