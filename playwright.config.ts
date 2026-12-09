import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Puerto exclusivo del e2e, distinto del de `astro dev`/`astro preview` (4321), para no
// probar por error un servidor que ya estuviera abierto.
const PORT = 4400;
const CI = Boolean(process.env.CI);

const desktop = devices['Desktop Chrome'];
const viewport = (width: number, height: number) => ({ ...desktop, viewport: { width, height } });

export default defineConfig({
  testDir: 'tests/e2e',
  // Los artefactos van a la carpeta temporal del sistema, fuera del repositorio.
  outputDir: join(tmpdir(), 'a49-playwright'),
  reporter: CI ? 'github' : 'list',
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: '1440', use: viewport(1440, 900) },
    { name: '1024', use: viewport(1024, 768) },
    { name: '768', use: viewport(768, 1024) },
    { name: '375', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } } },
    // Renderizador de Google: viewport muy alto, todo visible sin animar.
    { name: '1024x6000', use: viewport(1024, 6000) },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !CI,
    timeout: 180_000,
  },
});
