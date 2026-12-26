// Cambios del JSON-LD de main con fuente en `docs/fuentes.md`. Sin importar el JSON, para que lo
// usen también las pruebas e2e (Playwright no importa JSON sin atributo `type`).

/** Instagram de cada miembro (`docs/fuentes.md` §3, USR 2026-12-10). */
export const MEMBER_INSTAGRAM: Readonly<Record<string, string>> = {
  Marina: 'lost.in.entropy',
  Javi: 'jadver2005',
  Carlos: 'carlxs.llrn',
  Jesús: 'usseless_one',
  Guille: 'okmrwody',
  Nico: 'nicogespinosa',
};

interface EventLd {
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  organizer?: unknown;
  location: { name: string; address: Record<string, string> };
}

/**
 * Lo que debe generar la web nueva: el JSON-LD de main con estos cambios, cada uno con su fuente
 * en `docs/fuentes.md`:
 * - ADR 0002 §5: `startDate` con la fecha sola, porque la hora que llevaba era la de puertas
 *   (ya en `doorTime`);
 * - §4.1 y §4.2 (USR y webs de las salas, 2026-12-10): direcciones, hora de fin, orden de bandas
 *   de Fun Club, "Malandar Music Club" y sin `organizer` (los organizaron las propias bandas);
 * - §3 (USR 2026-12-10): el Instagram de cada miembro en su `sameAs`;
 * - §6 (USR 2026-12-11, logo e imagen para compartir sustituibles desde el panel): `logo` e
 *   `image` pasan a `/og/logo.jpg` y `/og/web.jpg`, que se generan desde la biblioteca;
 * - §1 (USR 2026-12-15): URL canónica actualizada de `a49epk.vercel.app` a
 *   `https://whatthea49.vercel.app/`;
 * - §1 (USR 2026-12-26): géneros del dossier nuevo, con flamenco y sin punk.
 */
export function applyChanges(main: unknown): Record<string, unknown> {
  const expected = JSON.parse(
    JSON.stringify(main).replaceAll('https://a49epk.vercel.app/', 'https://whatthea49.vercel.app/'),
  ) as {
    description: string;
    disambiguatingDescription: string;
    genre: string[];
    logo: string;
    image: string;
    event: EventLd[];
    member: { name: string; sameAs?: string[] }[];
  };
  const newGenres = (text: string) => text.replace('funk y punk', 'flamenco y funk');
  expected.description = newGenres(expected.description);
  expected.disambiguatingDescription = newGenres(expected.disambiguatingDescription);
  expected.genre = ['Rock alternativo', 'Flamenco', 'Funk'];
  expected.logo = expected.logo.replace('/img/logo.jpg', '/og/logo.jpg');
  expected.image = expected.image.replace('/og-image.jpg', '/og/web.jpg');
  for (const event of expected.event) {
    event.startDate = event.startDate.slice(0, 10);
    delete event.organizer;
  }
  const [funClub, malandar] = expected.event;
  if (funClub) {
    funClub.description = 'Concierto de A-49 y Mar de Plata en Fun Club, Sevilla.';
    funClub.endDate = '2026-12-04T22:30+01:00';
    funClub.location.address.streetAddress = 'Alameda de Hércules, 61';
  }
  if (malandar) {
    malandar.name = 'A-49 en Malandar Music Club';
    malandar.endDate = '2026-05-01T23:30+02:00';
    malandar.location.name = 'Malandar Music Club';
    malandar.location.address.streetAddress = 'Calle Torneo, 43';
  }
  for (const member of expected.member) {
    const handle = MEMBER_INSTAGRAM[member.name];
    if (handle) member.sameAs = [`https://www.instagram.com/${handle}/`];
  }
  return expected as unknown as Record<string, unknown>;
}
