import { describe, expect, it } from 'vitest';
import { site } from '@core/config/site';
import { assertPublishable, publishingProblem } from './guards';

describe('publishingProblem()', () => {
  it('"A-49 Sevilla" con cualquier guion, con espacio o junto', () => {
    const variants = [
      'A-49 Sevilla',
      'a-49 sevilla',
      'A49 Sevilla',
      'A 49 Sevilla',
      'A 49 Sevilla',
      'A‐49 Sevilla',
      'A‑49 Sevilla',
      'A‒49 Sevilla',
      'A–49 Sevilla',
      'A—49 Sevilla',
      'A−49 Sevilla',
      'A－49 Sevilla',
      'Ａ－４９ Sevilla',
      'A-49-Sevilla',
      'A-49 – Sevilla',
      'Concierto: A-49   Sevilla',
    ];
    for (const text of variants) {
      expect(publishingProblem(text), JSON.stringify(text)).toMatch(/autovía/);
    }
  });

  it('no confunde los textos de la banda que nombran Sevilla', () => {
    const ok = [
      'A-49 es una banda de Sevilla formada por seis músicos. Rock alternativo, funk y punk.',
      'A-49 · Banda de rock de Sevilla',
      'Concierto de Mar de Plata y A-49 en Fun Club, Sevilla.',
      '1 de mayo de 2026 · Sala Malandar, Sevilla',
      'LA49 Sevilla',
    ];
    for (const text of ok) expect(publishingProblem(text), text).toBeUndefined();
  });

  it('"a49rockband" (la otra banda A-49) en cualquier forma', () => {
    for (const text of [
      'https://www.instagram.com/a49rockband/',
      '@a49rockband',
      'A49RockBand',
      'a49_rock_band',
      'a49 rock band',
    ]) {
      expect(publishingProblem(text), text).toMatch(/otra banda/);
    }
  });

  it('un correo', () => {
    expect(publishingProblem('escribe a banda@ejemplo.es')).toMatch(/correo/);
    expect(publishingProblem('En redes: @what.the.a49.')).toBeUndefined();
  });

  it('los datos de site.ts se pueden publicar', () => {
    expect(publishingProblem(JSON.stringify(site))).toBeUndefined();
  });

  it('assertPublishable dice dónde está el problema', () => {
    expect(() => assertPublishable('@a49rockband', 'El JSON-LD')).toThrow(
      'El JSON-LD contiene "a49rockband" (es la otra banda A-49)',
    );
  });
});
