import type { Section } from './sections';

/**
 * SOLO PARA LA RAMA DE PRUEBA, no integrar: textos del dossier nuevo puestos encima de los
 * publicados, para verlos en una vista previa sin tocar el panel ni la base de datos.
 * Por posición de párrafo; los que no aparecen aquí se quedan como están.
 */
const TRIAL_TEXTS: Readonly<Record<string, readonly string[]>> = {
  banda: [
    'A-49 es una banda de Sevilla: seis músicos unidos por los ensayos, la amistad y las ganas de experimentar. Todo empezó cuando Javi y Guille buscaban con quién montar una banda.',
    'Rock alternativo, flamenco y funk, sin miedo a mezclar.',
  ],
  seis: [
    'Marina, Javi, Guille, Jesús, Carlos y Nico vienen cada uno de un palo distinto, y se nota en las canciones. Por eso el sonido de A-49 está en constante cambio.',
    'Rock flamenco, funk, rock alternativo, toques de psicodelia y hasta un poema recitado. Más que un género concreto, es un “arroz con cosas” que cambia con cada canción.',
  ],
  escenario: [
    'En el ensayo, las ideas se ponen a prueba hasta que son canciones.',
    'En directo, pasan a ser también del público.',
  ],
};

export function withTrialTexts(section: Section): Section {
  const texts = TRIAL_TEXTS[section.id];
  if (!texts) return section;
  return {
    ...section,
    paragraphs: section.paragraphs.map((paragraph, i) => {
      const es = texts[i];
      return es ? { ...paragraph, text: { ...paragraph.text, es } } : paragraph;
    }),
  };
}
