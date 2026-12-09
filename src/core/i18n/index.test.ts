import { describe, expect, it } from 'vitest';
import {
  allTexts,
  createTranslations,
  hasText,
  hasTexts,
  interpolate,
  mergeDictionaries,
  t,
  translator,
} from './index';

describe('mergeDictionaries()', () => {
  it('fusiona el núcleo, la UI y los módulos por idioma', () => {
    const merged = mergeDictionaries([
      { origin: 'core', texts: { es: { 'common.close': 'Cerrar' }, en: {} } },
      {
        origin: 'ui',
        prefix: 'ui',
        texts: { es: { 'ui.menu': 'Menú' }, en: { 'ui.menu': 'Menu' } },
      },
      { origin: 'concerts', prefix: 'concerts', texts: { es: { 'concerts.title': 'Conciertos' } } },
    ]);
    expect(merged.es).toEqual({
      'common.close': 'Cerrar',
      'ui.menu': 'Menú',
      'concerts.title': 'Conciertos',
    });
    expect(merged.en).toEqual({ 'ui.menu': 'Menu' });
  });

  it('rechaza una clave repetida en dos archivos', () => {
    const texts = { es: { 'common.close': 'Cerrar' } };
    expect(() =>
      mergeDictionaries([
        { origin: 'a.json', texts },
        { origin: 'b.json', texts },
      ]),
    ).toThrow(/repetida en a.json y b.json/);
  });

  it('exige el prefijo de la UI y de cada módulo', () => {
    expect(() =>
      mergeDictionaries([{ origin: 'news', prefix: 'news', texts: { es: { title: 'Noticias' } } }]),
    ).toThrow(/debe empezar por "news."/);
  });

  it('solo admite textos', () => {
    expect(() => mergeDictionaries([{ origin: 'x', texts: { es: { 'x.n': 3 } } }])).toThrow(
      /no es un texto/,
    );
    expect(() => mergeDictionaries([{ origin: 'x', texts: { es: ['x'] } }])).toThrow(/objeto/);
  });
});

describe('t() y hasText()', () => {
  it('fallan o responden false con una clave que no existe, sin recurrir a otro idioma', () => {
    expect(hasText('no.existe', 'es')).toBe(false);
    expect(hasText('constructor', 'es')).toBe(false);
    expect(() => t('no.existe', 'en')).toThrow(/Falta el texto "no.existe" en "en"/);
  });
});

describe('interpolate()', () => {
  it('rellena los huecos {nombre}', () => {
    expect(interpolate('Ver el cartel del concierto en {venue}', { venue: 'Fun Club' })).toBe(
      'Ver el cartel del concierto en Fun Club',
    );
    expect(interpolate('{d} · {d}', { d: 4 })).toBe('4 · 4');
    expect(interpolate('Sin huecos')).toBe('Sin huecos');
  });

  it('falla si falta un valor, en lugar de publicar un hueco vacío', () => {
    expect(() => interpolate('Hola {nombre}', {}, 'x.saludo')).toThrow(
      /Falta "\{nombre\}" en el texto "x.saludo"/,
    );
  });

  it('no confunde llaves que no son huecos', () => {
    expect(interpolate('{ } {1a}', {})).toBe('{ } {1a}');
  });
});

describe('createTranslations()', () => {
  const tr = createTranslations({
    es: { 'concerts.poster': 'Ver el cartel del concierto en {venue}', 'ui.close': 'Cerrar' },
    en: { 'ui.close': 'Close' },
  });

  it('t() devuelve el texto del idioma pedido con sus huecos', () => {
    expect(tr.t('ui.close', 'es')).toBe('Cerrar');
    expect(tr.t('ui.close', 'en')).toBe('Close');
    expect(tr.t('concerts.poster', 'es', { venue: 'Sala Malandar' })).toBe(
      'Ver el cartel del concierto en Sala Malandar',
    );
  });

  it('nunca recurre al español si falta el inglés', () => {
    expect(tr.hasText('concerts.poster', 'en')).toBe(false);
    expect(() => tr.t('concerts.poster', 'en', { venue: 'x' })).toThrow(/Falta el texto/);
  });

  it('hasTexts() exige todas las claves de una página en ese idioma', () => {
    expect(tr.hasTexts(['ui.close', 'concerts.poster'], 'es')).toBe(true);
    expect(tr.hasTexts(['ui.close', 'concerts.poster'], 'en')).toBe(false);
    expect(tr.hasTexts([], 'en')).toBe(true);
  });

  it('un texto vacío o de solo espacios no existe (igual que hasLocale)', () => {
    const blank = createTranslations({
      es: { 'ui.a': 'A', 'ui.empty': '', 'ui.spaces': ' \n\t ' },
      en: { 'ui.a': '  ', 'ui.empty': 'Empty' },
    });
    expect(blank.hasText('ui.empty', 'es')).toBe(false);
    expect(blank.hasText('ui.spaces', 'es')).toBe(false);
    expect(blank.hasText('ui.a', 'en')).toBe(false);
    expect(blank.hasTexts(['ui.a', 'ui.empty'], 'es')).toBe(false);
    expect(blank.hasTexts(['ui.empty'], 'en')).toBe(true);
    expect(() => blank.t('ui.empty', 'es')).toThrow(/Falta el texto "ui.empty" en "es"/);
  });

  it('translator() ata t() a un idioma', () => {
    expect(tr.translator('en')('ui.close')).toBe('Close');
  });
});

describe('diccionarios de la web', () => {
  it('allTexts() expone un diccionario por idioma', () => {
    expect(Object.keys(allTexts()).sort()).toEqual(['en', 'es']);
  });

  it('las funciones exportadas usan los diccionarios de la web', () => {
    expect(hasTexts([], 'es')).toBe(true);
    expect(() => translator('es')('no.existe')).toThrow(/Falta el texto/);
  });
});
