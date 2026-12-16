// Casos límite de WP2 añadidos por QA. Los marcados como «defecto» fallan con la
// implementación actual y documentan el comportamiento esperado.
import { describe, expect, it } from 'vitest';
import { concertStatus, nextConcert, splitConcerts } from '@core/domain/concertStatus';
import {
  calendarDate,
  isDateValue,
  toSchemaDate,
  toZonedIso,
  zonedInstant,
} from '@core/domain/dates';
import { isItemVisible, isModuleVisible, isPublished } from '@core/domain/visibility';
import { createTranslations, mergeDictionaries } from '@core/i18n/index';
import { routePath, routeLocales, type PageRoute } from '@core/i18n/routes';
import { publishingProblem } from '@core/seo/guards';
import { JsonLdFactory, serializeJsonLd } from '@core/seo/jsonld/factory';
import { SeoBuilder } from '@core/seo/SeoBuilder';
import type { SeoInput } from '@core/seo/types';

const at = (iso: string) => new Date(iso);

describe('concertStatus · bordes del día en Madrid', () => {
  it('fecha sola: hoy desde 00:00:00.000 hasta 23:59:59.999 de Madrid (invierno)', () => {
    expect(concertStatus('2026-12-04', at('2026-12-03T23:59:59.999+01:00'))).toBe('upcoming');
    expect(concertStatus('2026-12-04', at('2026-12-04T00:00:00.000+01:00'))).toBe('today');
    expect(concertStatus('2026-12-04', at('2026-12-04T23:59:59.999+01:00'))).toBe('today');
    expect(concertStatus('2026-12-04', at('2026-12-05T00:00:00.000+01:00'))).toBe('past');
  });

  it('fecha sola: bordes en horario de verano (UTC+2)', () => {
    expect(concertStatus('2026-05-01', at('2026-04-30T21:59:59.999Z'))).toBe('upcoming');
    expect(concertStatus('2026-05-01', at('2026-04-30T22:00:00.000Z'))).toBe('today');
    expect(concertStatus('2026-05-01', at('2026-05-01T21:59:59.999Z'))).toBe('today');
    expect(concertStatus('2026-05-01', at('2026-05-01T22:00:00.000Z'))).toBe('past');
  });

  it('día de primavera (23 h): el día termina a las 22:00 UTC', () => {
    expect(concertStatus('2026-03-29', at('2026-03-28T23:00:00Z'))).toBe('today');
    expect(concertStatus('2026-03-29', at('2026-03-29T21:59:59Z'))).toBe('today');
    expect(concertStatus('2026-03-29', at('2026-03-29T22:00:00Z'))).toBe('past');
  });

  it('día de otoño (25 h): el día termina a las 23:00 UTC', () => {
    expect(concertStatus('2026-10-25', at('2026-10-24T22:00:00Z'))).toBe('today');
    expect(concertStatus('2026-10-25', at('2026-10-25T22:59:59Z'))).toBe('today');
    expect(concertStatus('2026-10-25', at('2026-10-25T23:00:00Z'))).toBe('past');
  });

  it('con hora: un concierto a las 00:30 de Madrid es del día siguiente aunque en UTC no', () => {
    expect(calendarDate('2026-12-04T23:30:00Z')).toBe('2026-12-05');
    expect(concertStatus('2026-12-04T23:30:00Z', at('2026-12-05T12:00+01:00'))).toBe('today');
  });

  it('con hora en otra zona: se clasifica por el día de Madrid', () => {
    // 20:00 en Nueva York = 02:00 del día siguiente en Madrid.
    expect(calendarDate('2026-12-04T20:00-05:00')).toBe('2026-12-05');
  });

  it('un Date y la cadena equivalente dan el mismo estado', () => {
    const now = at('2026-12-04T12:00+01:00');
    const iso = '2026-12-04T20:30+01:00';
    expect(concertStatus(new Date(iso), now)).toBe(concertStatus(iso, now));
  });

  it('rechaza fechas y horas imposibles o sin zona', () => {
    for (const v of [
      '2026-02-29',
      '2026-13-01',
      '2026-12-04T20:30',
      '2026-12-04T24:00+01:00',
      '2026-12-04 20:30+01:00',
      '2026-12-04t20:30z',
      new Date('x'),
    ]) {
      expect(isDateValue(v), String(v)).toBe(false);
    }
    expect(isDateValue('2028-02-29')).toBe(true);
  });
});

describe('fechas · cambios de hora', () => {
  it('toZonedIso cruza el cambio de primavera con el desfase correcto', () => {
    expect(toZonedIso(at('2026-03-29T00:59:00Z'))).toBe('2026-03-29T01:59+01:00');
    expect(toZonedIso(at('2026-03-29T01:00:00Z'))).toBe('2026-03-29T03:00+02:00');
  });

  it('toZonedIso cruza el cambio de otoño con el desfase correcto', () => {
    expect(toZonedIso(at('2026-10-25T00:30:00Z'))).toBe('2026-10-25T02:30+02:00');
    expect(toZonedIso(at('2026-10-25T01:30:00Z'))).toBe('2026-10-25T02:30+01:00');
  });

  it('zonedInstant: hora repetida de otoño = la primera (verano)', () => {
    expect(zonedInstant('2026-10-25', '02:30').toISOString()).toBe('2026-10-25T00:30:00.000Z');
  });

  it('defecto (menor): zonedInstant con hora inexistente de primavera no devuelve una hora anterior al salto', () => {
    // 02:30 no existe el 29/3. Lo habitual (RFC 5545, Temporal "compatible") es 03:30 CEST.
    const instant = zonedInstant('2026-03-29', '02:30');
    expect(calendarDate(instant)).toBe('2026-03-29');
    expect(toZonedIso(instant) >= '2026-03-29T03:00').toBe(true);
  });

  it('toSchemaDate no inventa horas y conserva el desfase de la temporada', () => {
    expect(toSchemaDate('2026-12-04')).toBe('2026-12-04');
    expect(toSchemaDate('2026-05-01T17:30:00Z')).toBe('2026-05-01T19:30+02:00');
  });
});

describe('splitConcerts() y nextConcert()', () => {
  type C = { id: string; date: string };
  const dateOf = (c: C) => c.date;

  it('mismo día: la fecha sola va antes que la de hora; anteriores al revés', () => {
    const list: C[] = [
      { id: 'b', date: '2026-12-10T21:00+01:00' },
      { id: 'a', date: '2026-12-10' },
      { id: 'c', date: '2026-12-10T19:00+01:00' },
    ];
    const before = splitConcerts(list, dateOf, at('2026-12-01T12:00+01:00'));
    expect(before.upcoming.map((c) => c.id)).toEqual(['a', 'c', 'b']);
    const after = splitConcerts(list, dateOf, at('2026-12-20T12:00+01:00'));
    expect(after.past.map((c) => c.id)).toEqual(['b', 'c', 'a']);
  });

  it('el concierto de hoy ya empezado sigue siendo el próximo hasta medianoche', () => {
    const list: C[] = [
      { id: 'hoy', date: '2026-12-04T20:30+01:00' },
      { id: 'luego', date: '2026-12-20' },
    ];
    expect(nextConcert(list, dateOf, at('2026-12-04T23:59+01:00'))?.id).toBe('hoy');
    expect(nextConcert(list, dateOf, at('2026-12-05T00:00+01:00'))?.id).toBe('luego');
  });

  it('sin conciertos o todos pasados: no hay próximo', () => {
    expect(nextConcert([], dateOf, at('2026-12-04T12:00Z'))).toBeUndefined();
    expect(
      nextConcert([{ id: 'x', date: '2026-01-01' }], dateOf, at('2026-12-04T12:00Z')),
    ).toBeUndefined();
  });

  it('una fecha no válida falla en lugar de clasificarse en silencio', () => {
    expect(() =>
      splitConcerts([{ id: 'x', date: '04/12/2026' }], dateOf, at('2026-12-04T12:00Z')),
    ).toThrow();
  });

  it('empates: conserva el orden de entrada (orden estable)', () => {
    const list: C[] = [
      { id: '1', date: '2026-12-10' },
      { id: '2', date: '2026-12-10' },
    ];
    expect(splitConcerts(list, dateOf, at('2026-12-01T12:00Z')).upcoming.map((c) => c.id)).toEqual([
      '1',
      '2',
    ]);
  });
});

describe('visibility', () => {
  it('un estado desconocido o nulo (datos de la BD) nunca es publicado', () => {
    expect(isPublished.isSatisfiedBy({ status: 'archived' } as never)).toBe(false);
    expect(isPublished.isSatisfiedBy({ status: null } as never)).toBe(false);
  });

  it('un módulo activo sin capacidad no es visible aunque tenga contenido', () => {
    const item = isItemVisible<{ status?: 'published' }>('es');
    expect(
      isModuleVisible({ requires: [true, false], items: [{ status: 'published' }], item }),
    ).toBe(false);
  });

  it('un elemento sin inglés no es visible en inglés aunque esté publicado', () => {
    type M = { status: 'published'; bio?: { es: string; en?: string } };
    const spec = isItemVisible<M>('en', (m) => [m.bio]);
    expect(spec.isSatisfiedBy({ status: 'published', bio: { es: 'Bio' } })).toBe(false);
    expect(spec.isSatisfiedBy({ status: 'published', bio: { es: 'Bio', en: ' ' } })).toBe(false);
  });
});

describe('i18n', () => {
  it('t() nunca usa el español como respaldo del inglés', () => {
    const tr = createTranslations({ es: { 'a.b': 'Hola' }, en: {} });
    expect(() => tr.t('a.b', 'en')).toThrow();
    expect(tr.hasText('a.b', 'en')).toBe(false);
  });

  it('una clave repetida entre archivos falla en cualquier idioma', () => {
    expect(() =>
      mergeDictionaries([
        { origin: 'a', texts: { en: { 'x.y': 'A' } } },
        { origin: 'b', texts: { en: { 'x.y': 'B' } } },
      ]),
    ).toThrow(/repetida/);
  });

  it('defecto: un texto vacío o en blanco en inglés no cuenta como traducido', () => {
    // localized()/hasLocale ya tratan '' y '  ' como sin traducir; hasText() debería coincidir.
    const tr = createTranslations({
      es: { 'a.b': 'Hola', 'a.c': 'Adiós' },
      en: { 'a.b': '', 'a.c': '  ' },
    });
    expect(tr.hasText('a.b', 'en')).toBe(false);
    expect(tr.hasTexts(['a.c'], 'en')).toBe(false);
  });

  it('una clave de módulo con el prefijo de otro módulo se rechaza', () => {
    expect(() =>
      mergeDictionaries([
        {
          origin: 'src/modules/news/i18n.json',
          prefix: 'news',
          texts: { es: { 'newsletter.x': 'X' } },
        },
      ]),
    ).toThrow(/debe empezar por "news\."/);
  });
});

describe('rutas por idioma', () => {
  it('sin contenido en inglés no hay ruta en inglés (portada y fichas)', () => {
    const route: PageRoute = {
      name: 'ficha',
      path: { es: 'conciertos/[slug]', en: 'gigs/[slug]' },
      content: [{ es: 'Crónica' }],
    };
    expect(routeLocales(route, { slug: 'malandar' })).toEqual(['es']);
    expect(routePath(route, 'en', { slug: 'malandar' })).toBeUndefined();
  });

  it('un slug en inglés que falta en los parámetros anula la página en inglés', () => {
    const route: PageRoute = {
      name: 'ficha',
      path: { es: 'conciertos/[slug]', en: 'gigs/[slug]' },
      content: [{ es: 'A', en: 'A' }],
    };
    expect(routeLocales(route, { slug: { es: 'malandar' } })).toEqual(['es']);
  });
});

describe('SeoBuilder', () => {
  const base: SeoInput = { title: 'T', description: 'D', locale: 'es', path: '/' };

  it('no publica hreflang ni og:locale:alternate con un solo idioma', () => {
    const head = SeoBuilder.from({ ...base, alternates: { es: '/' } }).build();
    const html = JSON.stringify(head.tags);
    expect(html).not.toContain('hreflang');
    expect(html).not.toContain('og:locale:alternate');
  });

  it('defecto: una ruta protocol-relative no saca el canonical a otro dominio', () => {
    const build = () => SeoBuilder.from({ ...base, path: '//otro.example/x' }).build();
    let canonical: string | undefined;
    try {
      const link = build().tags.find((t) => t.tag === 'link' && t.attrs.rel === 'canonical');
      canonical = link?.tag === 'link' ? link.attrs.href : undefined;
    } catch {
      canonical = 'rechazada';
    }
    expect(
      canonical === 'rechazada' || canonical?.startsWith('https://whatthea49.vercel.app/'),
    ).toBe(true);
  });

  it('el JSON-LD no puede cerrar el <script> con datos', () => {
    const factory = new JsonLdFactory({ locale: 'es', now: at('2026-12-08T12:00Z') });
    const node = factory.create('BreadcrumbList', {
      items: [{ name: '</script><script>alert(1)</script>', path: '/' }],
    });
    const json = serializeJsonLd({ '@context': 'https://schema.org', ...node });
    expect(json).not.toContain('<');
    expect(JSON.parse(json).itemListElement[0].name).toBe('</script><script>alert(1)</script>');
  });
});

describe('guardas de publicación', () => {
  it('detectan un correo en cualquier forma habitual', () => {
    for (const text of [
      'escríbenos a banda@example.com',
      'BANDA.A49+info@Sub.Example.ES',
      '{"email":"x_y@example.org"}',
    ]) {
      expect(publishingProblem(text), text).toMatch(/correo/);
    }
  });

  it('no confunden las arrobas de las redes con un correo', () => {
    for (const text of [
      'En redes: @what.the.a49.',
      'https://www.tiktok.com/@what.the.a49',
      'A-49 · Banda de rock de Sevilla',
    ]) {
      expect(publishingProblem(text), text).toBeUndefined();
    }
  });

  it('detectan "A-49 Sevilla" con variantes de espacio, guion y mayúsculas', () => {
    for (const text of ['A-49 Sevilla', 'a49 sevilla', 'A-49 Sevilla', 'A-49\nSevilla']) {
      expect(publishingProblem(text), JSON.stringify(text)).toMatch(/autovía/);
    }
  });

  it('defecto: detectan "A-49 Sevilla" escrito con otros guiones o con espacio', () => {
    // Guion no separable (U+2011), guion de Word (U+2010), raya corta (U+2013) y espacio.
    for (const text of ['A‑49 Sevilla', 'A‐49 Sevilla', 'A–49 Sevilla', 'A 49 Sevilla']) {
      expect(publishingProblem(text), JSON.stringify(text)).toMatch(/autovía/);
    }
  });
});
