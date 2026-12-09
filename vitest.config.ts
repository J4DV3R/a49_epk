/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

// getViteConfig hace que los tests resuelvan igual que Astro (alias, módulos virtuales `astro:*`).
export default getViteConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
});
