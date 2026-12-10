/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

// getViteConfig hace que los tests resuelvan igual que Astro (alias, módulos virtuales `astro:*`).
export default getViteConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Las pruebas con base de datos arrancan un Postgres en memoria (PGlite, WASM) y aplican las
    // migraciones en `beforeAll`. Con todos los archivos en paralelo, ese arranque puede pasar de
    // los 10 s por defecto aunque nada falle; 60 s deja margen sin ocultar un cuelgue real.
    hookTimeout: 60_000,
  },
});
