import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { registry } from './index';

const modulesDir = fileURLToPath(new URL('.', import.meta.url));
const folders = readdirSync(modulesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(modulesDir, entry.name, 'index.ts')))
  .map((entry) => entry.name)
  .sort();

describe('registro de la web', () => {
  it('contiene exactamente los módulos que tienen carpeta con index.ts', () => {
    const registered = registry.list().map((m) => m.key);
    expect(registered.sort()).toEqual(folders);
  });
});
