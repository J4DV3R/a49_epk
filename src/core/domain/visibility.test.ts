import { describe, expect, it } from 'vitest';
import type { Localized } from '@core/content/localized';
import type { PublicationStatus } from './enums';
import { satisfying, specification } from './specification';
import { hasContentIn, isItemVisible, isModuleVisible, isPublished } from './visibility';

interface Member {
  name: string;
  status?: PublicationStatus;
  bio?: Localized<string>;
}

const marina: Member = { name: 'Marina', status: 'published' };
const conBio: Member = { name: 'Javi', status: 'published', bio: { es: 'Guitarra.' } };
const bilingue: Member = { name: 'Carlos', status: 'published', bio: { es: 'Sí.', en: 'Yes.' } };
const borrador: Member = { name: 'Jesús', status: 'draft', bio: { es: 'Bajo.' } };
const enBlanco: Member = { name: 'Guille', status: 'published', bio: { es: '  ' } };

describe('Specification', () => {
  const par = specification((n: number) => n % 2 === 0);
  const grande = specification((n: number) => n > 10);

  it('combina con and, or y not', () => {
    expect(par.and(grande).isSatisfiedBy(12)).toBe(true);
    expect(par.and(grande).isSatisfiedBy(8)).toBe(false);
    expect(par.or(grande).isSatisfiedBy(11)).toBe(true);
    expect(par.or(grande).isSatisfiedBy(7)).toBe(false);
    expect(par.not().isSatisfiedBy(7)).toBe(true);
    expect(par.and(grande.not()).isSatisfiedBy(4)).toBe(true);
  });

  it('satisfying filtra en orden', () => {
    expect(satisfying([1, 2, 3, 4, 12], par)).toEqual([2, 4, 12]);
  });
});

describe('isPublished', () => {
  it('solo publicado o sin estado propio; nunca un borrador', () => {
    expect(isPublished.isSatisfiedBy({ status: 'published' })).toBe(true);
    expect(isPublished.isSatisfiedBy({})).toBe(true);
    expect(isPublished.isSatisfiedBy({ status: 'draft' })).toBe(false);
  });
});

describe('visibilidad por elemento (R-04b)', () => {
  const ficha = (locale: 'es' | 'en') => isItemVisible<Member>(locale, (m) => [m.bio]);

  it('sin bio no hay ficha de miembro', () => {
    expect(ficha('es').isSatisfiedBy(marina)).toBe(false);
    expect(ficha('es').isSatisfiedBy(conBio)).toBe(true);
  });

  it('un borrador nunca es visible, aunque tenga bio', () => {
    expect(ficha('es').isSatisfiedBy(borrador)).toBe(false);
  });

  it('un texto en blanco no cuenta como contenido', () => {
    expect(ficha('es').isSatisfiedBy(enBlanco)).toBe(false);
  });

  it('sin inglés no hay ficha en inglés: nunca se recurre al español', () => {
    expect(ficha('en').isSatisfiedBy(conBio)).toBe(false);
    expect(ficha('en').isSatisfiedBy(bilingue)).toBe(true);
  });

  it('sin campos exigidos basta con estar publicado', () => {
    expect(isItemVisible<Member>('en').isSatisfiedBy(marina)).toBe(true);
    expect(isItemVisible<Member>('en').isSatisfiedBy(borrador)).toBe(false);
  });

  it('hasContentIn exige todos los campos', () => {
    const titleAndBody = hasContentIn<{ t?: Localized<string>; b?: Localized<string> }>(
      'es',
      (x) => [x.t, x.b],
    );
    expect(titleAndBody.isSatisfiedBy({ t: { es: 'a' }, b: { es: 'b' } })).toBe(true);
    expect(titleAndBody.isSatisfiedBy({ t: { es: 'a' } })).toBe(false);
  });
});

describe('visibilidad por módulo', () => {
  const item = isItemVisible<Member>('es', (m) => [m.bio]);

  it('visible si está activo y tiene algún elemento visible', () => {
    expect(isModuleVisible({ items: [marina, conBio], item })).toBe(true);
  });

  it('oculto sin elementos o si ninguno es visible', () => {
    expect(isModuleVisible({ items: [], item })).toBe(false);
    expect(isModuleVisible({ items: [marina, borrador, enBlanco], item })).toBe(false);
  });

  it('oculto si está desactivado', () => {
    expect(isModuleVisible({ enabled: false, items: [conBio], item })).toBe(false);
  });

  it('oculto si le falta una capacidad (p. ej. correo para la newsletter)', () => {
    expect(isModuleVisible({ requires: [false], items: [conBio], item })).toBe(false);
    expect(isModuleVisible({ requires: [true, true], items: [conBio], item })).toBe(true);
    expect(isModuleVisible({ requires: [true, false], items: [conBio], item })).toBe(false);
  });
});
