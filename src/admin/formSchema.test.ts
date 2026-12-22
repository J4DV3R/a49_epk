import { z } from 'astro/zod';
import { describe, expect, it } from 'vitest';
import { concertSchema } from '@modules/concerts/schema';
import { memberSchema } from '@modules/members/schema';
import { pressSchema } from '@modules/press/schema';
import {
  changedFields,
  formValuesToPayload,
  moduleFields,
  payloadToFormValues,
} from './formSchema';

describe('WP7 · derivación de formularios del panel desde schema.ts', () => {
  it('deriva los campos de todos los módulos persistentes sin errores', () => {
    const concertFields = moduleFields(concertSchema);
    expect(concertFields.map((f) => f.name)).toContain('starts_at');
    expect(concertFields.map((f) => f.name)).toContain('lineup');
    expect(concertFields.map((f) => f.name)).not.toContain('id');

    const memberFields = moduleFields(memberSchema);
    expect(memberFields.map((f) => f.name)).toEqual([
      'slug',
      'name',
      'role',
      'bio',
      'photo_id',
      'instagram',
      'sort_order',
      'status',
    ]);

    const pressFields = moduleFields(pressSchema);
    expect(pressFields.map((f) => f.name)).toContain('outlet');
    expect(pressFields.map((f) => f.name)).toContain('quote');
    const quoteField = pressFields.find((f) => f.name === 'quote');
    expect(quoteField?.required).toBe(false);
    expect(quoteField?.fields?.find((f) => f.name === 'quote.es')?.required).toBe(false);
    const pressPayload = formValuesToPayload(
      pressFields,
      payloadToFormValues(pressFields, {
        outlet: 'Canal Sevilla',
        title: 'Entrevista a A-49',
        url: 'https://www.youtube.com/watch?v=ptbPFROsCjU',
        sort_order: 2,
        status: 'published',
      }),
    );
    expect(pressPayload.quote).toBeNull();
  });

  it('un campo nuevo en el esquema aparece automáticamente en el formulario sin tocar el panel', () => {
    const extended = memberSchema.extend({
      instagram_handle: z.string().trim().min(2).optional(),
    });
    const fields = moduleFields(extended);
    const added = fields.find((f) => f.name === 'instagram_handle');
    expect(added).toMatchObject({ name: 'instagram_handle', kind: 'text', required: false });

    const values = payloadToFormValues(fields, {
      slug: 'marina',
      name: 'Marina',
      role: { es: 'Voz' },
      sort_order: 1,
      status: 'published',
      instagram_handle: '@marina',
    });
    expect(values['instagram_handle']).toBe('@marina');

    const payload = formValuesToPayload(fields, {
      ...values,
      instagram_handle: '@marina.a49',
    });
    expect(payload.instagram_handle).toBe('@marina.a49');
    expect(payload.role).toEqual({ es: 'Voz' });
    expect(payload.sort_order).toBe(1);
  });

  it('convierte ida y vuelta listas, fechas, números y campos vacíos opcionales', () => {
    const fields = moduleFields(concertSchema);
    const values = payloadToFormValues(fields, {
      slug: 'fun-club-2026-12-04',
      date: '2026-12-04',
      doors_at: new Date('2026-12-04T20:30:00Z'),
      venue_id: 'fun-club',
      name: { es: 'A-49 en Fun Club' },
      event_status: 'scheduled',
      lineup: ['Mar de Plata', 'A-49'],
      price_online_cents: 1000,
      status: 'published',
    });

    expect(values['date']).toBe('04-12-2026');
    expect(values['lineup']).toBe('Mar de Plata\nA-49');
    expect(values['price_online_cents']).toBe('1000');

    const payload = formValuesToPayload(fields, values);
    expect(payload.date).toBe('2026-12-04');
    expect(payload.lineup).toEqual(['Mar de Plata', 'A-49']);
    expect(payload.price_online_cents).toBe(1000);
    expect(payload.price_door_cents).toBeNull();
    expect(payload.name).toEqual({ es: 'A-49 en Fun Club' });
    expect(typeof payload.doors_at).toBe('string');
  });

  it('al editar solo se mandan los campos cambiados y se conserva el inglés guardado', () => {
    const fields = moduleFields(concertSchema);
    const record = {
      slug: 'fun-club',
      date: '2026-12-04',
      doors_at: new Date('2026-12-04T19:30:00Z'),
      venue_id: 'fun-club',
      name: { es: 'Concierto', en: 'Concert' },
      event_status: 'scheduled',
      lineup: ['A-49'],
      status: 'published',
    };
    const values = payloadToFormValues(fields, record);
    const before = formValuesToPayload(fields, values, record);
    expect(changedFields(before, formValuesToPayload(fields, { ...values }, record))).toEqual({});

    const after = formValuesToPayload(
      fields,
      { ...values, 'name.es': 'Concierto nuevo', event_status: 'cancelled' },
      record,
    );
    expect(changedFields(before, after)).toEqual({
      name: { es: 'Concierto nuevo', en: 'Concert' },
      event_status: 'cancelled',
    });
  });
});
