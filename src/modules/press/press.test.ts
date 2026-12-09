import { describe, expect, it } from 'vitest';
import moduleDef from './index';
import { pressSubjectOfInputs } from './jsonld';
import { pressSchema } from './schema';

describe('módulo press', () => {
  it('es visible y devuelve los subjectOf esperados para MusicGroup', async () => {
    expect(await moduleDef.isVisible({ locale: 'es' })).toBe(true);
    expect(await pressSubjectOfInputs()).toEqual([
      {
        headline: 'A-49, la unión ante el caos',
        url: 'https://bolosur.substack.com/p/a-49-la-union-ante-el-caos',
        publisher: 'Bolosur',
      },
    ]);
  });

  it('rechaza URLs no https o campos desconocidos', () => {
    expect(() =>
      pressSchema.parse({
        id: 'x',
        outlet: 'Medio',
        title: 'Título',
        url: 'http://example.org/nota',
        sort_order: 1,
        status: 'published',
      }),
    ).toThrow();
  });
});
