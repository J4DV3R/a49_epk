/**
 * Patrón Specification: una regla de negocio con nombre que se combina con `and`, `or` y `not`.
 * Las reglas de visibilidad y de estado de los conciertos se escriben una vez aquí, en
 * `domain/`, y las comparten el build, el cron y el cliente.
 */
export interface Specification<T> {
  isSatisfiedBy(candidate: T): boolean;
  and(other: Specification<T>): Specification<T>;
  or(other: Specification<T>): Specification<T>;
  not(): Specification<T>;
}

export function specification<T>(predicate: (candidate: T) => boolean): Specification<T> {
  const spec: Specification<T> = {
    isSatisfiedBy: (candidate) => predicate(candidate),
    and: (other) => specification((c) => spec.isSatisfiedBy(c) && other.isSatisfiedBy(c)),
    or: (other) => specification((c) => spec.isSatisfiedBy(c) || other.isSatisfiedBy(c)),
    not: () => specification((c) => !spec.isSatisfiedBy(c)),
  };
  return spec;
}

/** Elementos que cumplen la regla, en su orden. */
export function satisfying<T>(items: Iterable<T>, spec: Specification<T>): T[] {
  return [...items].filter((item) => spec.isSatisfiedBy(item));
}
