import { ModuleRegistry } from '../core/modules';

/**
 * Registro de la web. Cada módulo de `src/modules/<m>/index.ts` exporta su `ModuleDefinition`
 * y se añade a esta lista; nada más del núcleo hay que tocar.
 */
export const registry = new ModuleRegistry([]);
