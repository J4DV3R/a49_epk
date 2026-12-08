import { discoverModules, ModuleRegistry, type ModuleExports } from '@core/modules';

/**
 * Registro de la web. Cada carpeta `src/modules/<clave>/` con un `index.ts` que exporta por
 * defecto su definición (`defineModule`) se registra sola: no hay que editar este archivo.
 * La activación y el orden salen de `codeSettings` hasta que WP3/WP7 conecten `settings`.
 */
export const registry = new ModuleRegistry(
  discoverModules(import.meta.glob<ModuleExports>('./*/index.ts', { eager: true })),
);
