import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import CalendarLinks from './components/CalendarLinks.astro';

let container: AstroContainer;

beforeAll(async () => {
  container = await AstroContainer.create();
});

describe('<CalendarLinks>', () => {
  it('con concierto (ficha de uno futuro): "Añadir al calendario" y la suscripción', async () => {
    const html = await container.renderToString(CalendarLinks, {
      props: {
        locale: 'es',
        event: {
          google: 'https://calendar.google.com/calendar/render?action=TEMPLATE',
          ics: '/conciertos/sala-2027-01-01.ics',
        },
      },
    });
    expect(html).toContain('Añadir al calendario');
    expect(html).toContain('href="/conciertos/sala-2027-01-01.ics"');
    expect(html).toContain('Suscribirse al calendario de conciertos');
  });

  it('sin concierto (listado o ficha de uno pasado): solo la suscripción al feed', async () => {
    const html = await container.renderToString(CalendarLinks, { props: { locale: 'es' } });
    expect(html).not.toContain('Añadir al calendario');
    expect(html).toContain('Suscribirse al calendario de conciertos');
    expect(html).toContain('webcal://');
  });
});
