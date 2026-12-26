import { describe, expect, it } from 'vitest';
import { withDossierTexts } from './dossierTexts';
import type { Section } from './sections';
import sections from './seeds/sections.json';

const section = (id: string) => sections.find((s) => s.id === id) as Section;
const texts = (s: Section) => s.paragraphs.map((p) => p.text.es);

describe('withDossierTexts', () => {
  it('cambia los párrafos del dossier anterior y conserva el resto', () => {
    expect(texts(withDossierTexts(section('banda')))[1]).toBe(
      'Rock alternativo, flamenco y funk, sin miedo a mezclar.',
    );
    for (const id of ['banda', 'seis']) {
      const before = texts(section(id));
      const after = texts(withDossierTexts(section(id)));
      expect(after).toHaveLength(before.length);
      after.forEach((text, i) => expect(text).not.toBe(before[i]));
    }
    const stage = section('escenario');
    const changed = withDossierTexts(stage);
    expect(changed.paragraphs[1]?.text.es).toBe('En directo, pasan a ser también del público.');
    expect(changed.paragraphs[2]).toEqual(stage.paragraphs[2]);
    expect(withDossierTexts(section('sonido'))).toEqual(section('sonido'));
  });

  it('no toca un texto guardado en el panel', () => {
    const edited: Section = {
      ...section('banda'),
      paragraphs: [{ text: { es: 'Un texto escrito por la banda.' }, lead: true }],
    };
    expect(withDossierTexts(edited)).toEqual(edited);
  });
});
