/** Métodos HTTP que no deben cambiar nada: no pasan la comprobación CSRF ni la de origen. */
export const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);
