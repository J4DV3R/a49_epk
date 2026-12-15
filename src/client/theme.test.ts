import { describe, expect, it } from 'vitest';
import { nextTheme, normalizeTheme } from './theme';

describe('selector de modo blanco', () => {
  it('normaliza valores desconocidos al tema oscuro por defecto', () => {
    expect(normalizeTheme('light')).toBe('light');
    expect(normalizeTheme('dark')).toBe('dark');
    expect(normalizeTheme(null)).toBe('dark');
    expect(normalizeTheme(undefined)).toBe('dark');
    expect(normalizeTheme('otro')).toBe('dark');
  });

  it('alterna entre oscuro y blanco', () => {
    expect(nextTheme('dark')).toBe('light');
    expect(nextTheme('light')).toBe('dark');
  });
});
