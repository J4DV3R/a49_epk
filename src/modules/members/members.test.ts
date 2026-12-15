import { describe, expect, it } from 'vitest';
import moduleDef from './index';
import { memberJsonLd, membersJsonLdInputs } from './jsonld';
import { hasMemberPage, memberSchema } from './schema';

describe('módulo members', () => {
  it('es visible en español y oculto en inglés sin textos de la banda', async () => {
    expect(await moduleDef.isVisible({ locale: 'es' })).toBe(true);
    expect(await moduleDef.isVisible({ locale: 'en' })).toBe(false);
  });

  it('hasMemberPage exige bio en el idioma (R-04b)', () => {
    const withoutBio = memberSchema.parse({
      id: 'marina',
      slug: 'marina',
      name: 'Marina',
      role: { es: 'Voz' },
      sort_order: 1,
      status: 'published',
    });
    expect(hasMemberPage(withoutBio, 'es')).toBe(false);

    const withBio = memberSchema.parse({
      ...withoutBio,
      bio: { es: 'Voz principal de A-49.' },
    });
    expect(hasMemberPage(withBio, 'es')).toBe(true);
    expect(hasMemberPage(withBio, 'en')).toBe(false);
  });

  it('membersJsonLdInputs y memberJsonLd generan nodos Person válidos', async () => {
    const inputs = await membersJsonLdInputs('es');
    expect(inputs).toHaveLength(6);
    expect(inputs[0]).toEqual({
      name: 'Marina',
      sameAs: ['https://www.instagram.com/lost.in.entropy/'],
    });

    const withBio = memberSchema.parse({
      id: 'marina',
      slug: 'marina',
      name: 'Marina',
      role: { es: 'Voz' },
      bio: { es: 'Voz principal de A-49.' },
      sort_order: 1,
      status: 'published',
    });
    expect(memberJsonLd(withBio, 'es', new Map(), '/banda/marina')).toMatchObject({
      '@type': 'Person',
      name: 'Marina',
      description: 'Voz principal de A-49.',
      memberOf: { '@id': 'https://whatthea49.vercel.app/#banda' },
    });
  });
});
