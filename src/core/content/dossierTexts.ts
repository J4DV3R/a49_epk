import type { Section } from './sections';

/**
 * Textos del dossier nuevo (USR 2026-12-26) para los párrafos que en la base de datos siguen con
 * el texto del dossier anterior. Cada par es [texto anterior, texto nuevo]: solo se cambia el que
 * coincide letra por letra, así que lo que la banda guarde en `/admin/bloques` siempre manda.
 * Cuando estén pegados en el panel, este archivo y su uso en `sections.ts` sobran.
 */
const DOSSIER_TEXTS: ReadonlyMap<string, string> = new Map([
  [
    'A-49 es una banda de Sevilla formada por seis músicos que fueron encontrando su espacio común entre ensayos, amistad y ganas de experimentar. El proyecto comenzó cuando Javi y Guille buscaban músicos con quienes montar una banda y fue creciendo hasta consolidar una formación de seis integrantes.',
    'A-49 es una banda de Sevilla: seis músicos unidos por los ensayos, la amistad y las ganas de experimentar. Todo empezó cuando Javi y Guille buscaban con quién montar una banda.',
  ],
  [
    'Su sonido combina referencias de rock alternativo, funk y punk, con una actitud abierta a mezclar influencias y a buscar una identidad propia.',
    'Rock alternativo, flamenco y funk, sin miedo a mezclar.',
  ],
  [
    'A-49 reúne seis sensibilidades distintas: Marina, Javi, Guille, Jesús, Carlos y Nico aportan ideas y puntos de vista que confluyen en lo que es la banda.',
    'Marina, Javi, Guille, Jesús, Carlos y Nico vienen cada uno de un palo distinto, y se nota en las canciones. Por eso el sonido de A-49 está en constante cambio.',
  ],
  [
    'El enfoque de la banda se centra en el aprendizaje, la búsqueda de sonidos nuevos y dejar espacio para que distintas ideas musicales convivan. Enriqueciendo lo que hacemos y dando un soplo de aire fresco a la escena musical.',
    'Rock flamenco, funk, rock alternativo, toques de psicodelia y hasta un poema recitado. Más que un género concreto, es un “arroz con cosas” que cambia con cada canción.',
  ],
  [
    'El ensayo es el espacio donde esas ideas se ponen a prueba y las canciones van tomando forma. Puede ocurrir que la intención de alguien con una idea acabe transformándose en una canción con un propósito totalmente distinto.',
    'En el ensayo, las ideas se ponen a prueba hasta que son canciones.',
  ],
  [
    'El directo es el siguiente paso: compartir ese trabajo con el público y seguir aprendiendo como banda. Nuestra propuesta está en evolución, igual que nuestro sonido.',
    'En directo, pasan a ser también del público.',
  ],
]);

export function withDossierTexts(section: Section): Section {
  return {
    ...section,
    paragraphs: section.paragraphs.map((paragraph) => {
      const es = DOSSIER_TEXTS.get(paragraph.text.es);
      return es ? { ...paragraph, text: { ...paragraph.text, es } } : paragraph;
    }),
  };
}
