import { describe, expect, it } from 'vitest';
import { showBackToTop } from './back-to-top';
import { heroProgress } from './hero';
import { centerOffset, clamp, scrollProgress } from './scroll';
import { activeSection, SPY_LINE } from './scroll-spy';

describe('clamp()', () => {
  it('limita al intervalo', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
  });
});

describe('scrollProgress()', () => {
  it('va de 0 a 1 según lo recorrido', () => {
    expect(scrollProgress({ y: 0, viewport: 800, height: 2800 })).toBe(0);
    expect(scrollProgress({ y: 1000, viewport: 800, height: 2800 })).toBe(0.5);
    expect(scrollProgress({ y: 2000, viewport: 800, height: 2800 })).toBe(1);
  });

  it('no pasa de 1 (rebote de iOS) y vale 0 si la página no tiene scroll', () => {
    expect(scrollProgress({ y: 2100, viewport: 800, height: 2800 })).toBe(1);
    expect(scrollProgress({ y: 0, viewport: 800, height: 600 })).toBe(0);
  });
});

describe('centerOffset()', () => {
  it('es 0 con el elemento centrado en la ventana', () => {
    expect(centerOffset({ top: 300, height: 200 }, 800, 0.06)).toBeCloseTo(0);
  });

  it('se mueve en sentido contrario a la distancia al centro', () => {
    expect(centerOffset({ top: 500, height: 200 }, 800, 0.06)).toBeCloseTo(-12);
    expect(centerOffset({ top: 100, height: 200 }, 800, 0.06)).toBeCloseTo(12);
  });

  it('se limita a ±40 px', () => {
    expect(centerOffset({ top: 5000, height: 200 }, 800, 0.08)).toBe(-40);
    expect(centerOffset({ top: -5000, height: 200 }, 800, 0.08)).toBe(40);
  });
});

describe('activeSection()', () => {
  const metrics = { y: 1000, viewport: 1000, height: 6000 };

  it('es la última sección que ya ha pasado el 40 % de la ventana', () => {
    expect(SPY_LINE).toBe(0.4);
    expect(activeSection([-900, 100, 400, 1200], metrics)).toBe(2);
    expect(activeSection([-900, 100, 401, 1200], metrics)).toBe(1);
  });

  it('es la primera si ninguna ha llegado todavía', () => {
    expect(activeSection([500, 1200], metrics)).toBe(0);
  });

  it('ignora las secciones que no existen', () => {
    expect(activeSection([-900, null, 1200], metrics)).toBe(0);
  });

  it('es la última al llegar al final de la página', () => {
    expect(activeSection([-3000, -1000, 700], { y: 4996, viewport: 1000, height: 6000 })).toBe(2);
    expect(activeSection([-3000, -1000, 700], { y: 4990, viewport: 1000, height: 6000 })).toBe(1);
  });
});

describe('heroProgress()', () => {
  it('es la parte recorrida de la portada, hasta 1', () => {
    expect(heroProgress(0, 900)).toBe(0);
    expect(heroProgress(450, 900)).toBe(0.5);
    expect(heroProgress(2000, 900)).toBe(1);
  });

  it('no divide entre 0 si la portada aún no mide nada', () => {
    expect(heroProgress(0, 0)).toBe(0);
  });
});

describe('showBackToTop()', () => {
  it('aparece al pasar el 70 % de la portada', () => {
    expect(showBackToTop(630, 900)).toBe(false);
    expect(showBackToTop(631, 900)).toBe(true);
  });

  it('sin portada usa 600 px', () => {
    expect(showBackToTop(420, 0)).toBe(false);
    expect(showBackToTop(421, 0)).toBe(true);
  });
});
