import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sourceLiterals } from '@core/i18n/approval';
import { site } from './site';

const fuentes = readFileSync(new URL('../../../docs/fuentes.md', import.meta.url), 'utf8');

describe('site.social', () => {
  it('cada red lleva su nombre propio (ADR-0004), igual que en la web actual', () => {
    expect(site.social.map((s) => [s.network, s.label])).toEqual([
      ['instagram', 'Instagram'],
      ['tiktok', 'TikTok'],
      ['linktree', 'Linktree'],
    ]);
    // Los nombres de las tarjetas de contacto de main (fuentes.md §2.8).
    const literals = sourceLiterals(fuentes).es;
    for (const { label } of site.social) expect(literals.has(label), label).toBe(true);
  });
});
