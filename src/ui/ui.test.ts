import { describe, expect, it } from 'vitest';
import { cx, reveal, revealDelay, spaceClass } from './attrs';
import dictionary from './i18n.json';
import { raySegments, raysPath } from './rays';
import { fill, resolveLocale, uiText } from './text';

describe('raySegments()', () => {
  // Líneas del símbolo `#rayos` de main:index.html (posición 1, 2, 23, 46, 68 y 90).
  const ORIGINAL: Record<number, readonly string[]> = {
    0: ['158.0', '100.0', '198.0', '100.0'],
    1: ['157.9', '104.0', '197.8', '106.8'],
    22: ['102.0', '158.0', '103.4', '197.9'],
    45: ['42.0', '100.0', '2.0', '100.0'],
    67: ['98.0', '42.0', '96.6', '2.1'],
    89: ['157.9', '96.0', '197.8', '93.2'],
  };

  it('son los 90 rayos del original, con las mismas coordenadas', () => {
    const segments = raySegments();
    expect(segments).toHaveLength(90);
    for (const [index, line] of Object.entries(ORIGINAL)) {
      expect(segments[Number(index)]).toEqual(line);
    }
  });

  it('se pintan como un único trazado', () => {
    const path = raysPath();
    expect(path.startsWith('M158.0 100.0L198.0 100.0M157.9 104.0')).toBe(true);
    expect(path.match(/M/g)).toHaveLength(90);
  });
});

describe('fill()', () => {
  it('sustituye los valores', () => {
    expect(fill('Ver el cartel del concierto en {venue}', { venue: 'Sala X' })).toBe(
      'Ver el cartel del concierto en Sala X',
    );
  });

  it('falla si falta un valor', () => {
    expect(() => fill('Hola {nombre}', {})).toThrow(/\{nombre\}/);
  });
});

describe('uiText()', () => {
  it('lee los textos de src/ui/i18n.json', () => {
    expect(uiText('ui.mail.reveal', 'es')).toBe('Ver correo');
    expect(uiText('ui.event.poster', 'es', { venue: 'Sala X' })).toBe(
      'Ver el cartel del concierto en Sala X',
    );
  });

  it('falla con una clave que no existe', () => {
    expect(() => uiText('ui.no.existe', 'es')).toThrow();
  });
});

describe('resolveLocale()', () => {
  it('prefiere el idioma pasado, luego el de la página y si no, el español', () => {
    expect(resolveLocale('es', 'en')).toBe('en');
    expect(resolveLocale('en')).toBe('en');
    expect(resolveLocale(undefined)).toBe('es');
    expect(resolveLocale('fr')).toBe('es');
  });
});

describe('src/ui/i18n.json', () => {
  it('todas las claves llevan el prefijo ui.', () => {
    for (const texts of Object.values(dictionary)) {
      for (const key of Object.keys(texts)) expect(key).toMatch(/^ui\.[a-z]/);
    }
  });
});

describe('attrs', () => {
  it('cx() une las clases y descarta las vacías', () => {
    expect(cx('a', false, undefined, 'b', null, '')).toBe('a b');
    expect(cx(false, undefined)).toBeUndefined();
  });

  it('spaceClass() da la clase de espacio', () => {
    expect(spaceClass('lg')).toBe('space-lg');
    expect(spaceClass(undefined)).toBeUndefined();
  });

  it('revealDelay() solo pone retardo si es un número positivo', () => {
    expect(revealDelay(0.16)).toBe('--d:0.16s');
    expect(revealDelay(0)).toBeUndefined();
    expect(revealDelay(true)).toBeUndefined();
  });

  it('reveal() da la clase y el retardo', () => {
    expect(reveal()).toEqual({ class: 'reveal', style: undefined });
    expect(reveal(0.1, 'lead')).toEqual({ class: 'reveal lead', style: '--d:0.1s' });
    expect(reveal(false, 'lead')).toEqual({ class: 'lead', style: undefined });
  });
});
