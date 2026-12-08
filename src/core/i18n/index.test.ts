import { describe, expect, it } from 'vitest';
import { hasText, mergeDictionaries, t } from './index';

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
