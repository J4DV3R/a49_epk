import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Los colores solo se escriben en tokens.css: el resto de hojas y los `<style>` de los
 * componentes usan `var(--…)`. Así un cambio de paleta se hace en un único sitio.
 */
const SRC = fileURLToPath(new URL('..', import.meta.url));
const COLOR =
  /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|(?<![-\w])(?:white|black|red)(?![-\w])/gi;
// `#id` en selectores no son colores si no son hexadecimales; `white-space` no es un color.
const IGNORED = /white-space/g;

function files(dir: string, extension: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith(extension))
    .map((file) => join(dir, file));
}

function styleBlocks(source: string): string {
  return [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
}

function colors(css: string): string[] {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(IGNORED, '');
  return code.match(COLOR) ?? [];
}

describe('tokens de color', () => {
  it('tokens.css define la paleta', () => {
    const tokens = readFileSync(join(SRC, 'styles', 'tokens.css'), 'utf8');
    for (const name of ['--bg', '--fg', '--muted', '--red', '--red-soft', '--line']) {
      expect(tokens).toContain(`${name}:`);
    }
  });

  it('ninguna otra hoja de estilos escribe colores', () => {
    const sheets = files(join(SRC, 'styles'), '.css').filter((f) => !f.endsWith('tokens.css'));
    const found = sheets.flatMap((file) =>
      colors(readFileSync(file, 'utf8')).map((color) => `${relative(SRC, file)}: ${color}`),
    );
    expect(found).toEqual([]);
  });

  it('ningún componente ni layout escribe colores en su <style>', () => {
    const components = [
      ...files(join(SRC, 'ui'), '.astro'),
      ...files(join(SRC, 'layouts'), '.astro'),
    ];
    expect(components.length).toBeGreaterThan(0);
    const found = components.flatMap((file) =>
      colors(styleBlocks(readFileSync(file, 'utf8'))).map(
        (color) => `${relative(SRC, file)}: ${color}`,
      ),
    );
    expect(found).toEqual([]);
  });
});
