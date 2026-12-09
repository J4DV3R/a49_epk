import { describe, expect, it } from 'vitest';
import { isSlug, slugify, uniqueSlug } from './slug';

describe('slugify()', () => {
  it('quita tildes, eñes y signos', () => {
    expect(slugify('Jesús')).toBe('jesus');
    expect(slugify('Sala Malandar')).toBe('sala-malandar');
    expect(slugify('  Fun Club!! ')).toBe('fun-club');
    expect(slugify('Año del dragón')).toBe('ano-del-dragon');
    expect(slugify('A-49 · la unión ante el caos')).toBe('a-49-la-union-ante-el-caos');
    expect(slugify('¿?')).toBe('');
  });
});

describe('isSlug()', () => {
  it('acepta minúsculas, números y guiones simples', () => {
    expect(isSlug('malandar-2026-05-01')).toBe(true);
    expect(isSlug('Malandar')).toBe(false);
    expect(isSlug('-malandar')).toBe(false);
    expect(isSlug('mal--andar')).toBe(false);
    expect(isSlug('')).toBe(false);
    expect(isSlug(3)).toBe(false);
  });
});

describe('uniqueSlug()', () => {
  it('añade un número si el slug ya existe', () => {
    expect(uniqueSlug('Fun Club', [])).toBe('fun-club');
    expect(uniqueSlug('Fun Club', ['fun-club'])).toBe('fun-club-2');
    expect(uniqueSlug('Fun Club', ['fun-club', 'fun-club-2'])).toBe('fun-club-3');
    expect(() => uniqueSlug('!!', [])).toThrow();
  });
});
