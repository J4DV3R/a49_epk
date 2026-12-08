// Una sola Zod: las bases que genera drizzle-zod (WP3) y los esquemas de los módulos
// (`astro/zod`) son la misma instancia, así que se pueden refinar y combinar sin conversiones.
import { pgTable, text } from 'drizzle-orm/pg-core';
import { createSelectSchema } from 'drizzle-zod';
import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { localized } from '@core/content/localized';

const posts = pgTable('posts', { id: text('id').primaryKey(), slug: text('slug').notNull() });

describe('Zod única', () => {
  it('drizzle-zod genera esquemas de la misma Zod que astro/zod', () => {
    const base = createSelectSchema(posts);
    expect(base).toBeInstanceOf(z.ZodObject);
  });

  it('la base de una tabla se refina con campos localizados', () => {
    const schema = createSelectSchema(posts).extend({ title: localized(z.string()) });
    expect(schema.parse({ id: '1', slug: 'hola', title: { es: 'Hola' } })).toEqual({
      id: '1',
      slug: 'hola',
      title: { es: 'Hola' },
    });
    expect(schema.safeParse({ id: '1', slug: 'hola', title: { es: ' ' } }).success).toBe(false);
  });
});
