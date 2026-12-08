# Módulos

Un módulo = una carpeta + su registro (RNF-11).

1. Crea `src/modules/<m>/` con `schema.ts`, `repository.ts`, `index.ts` y, si los necesita,
   `jsonld.ts`, `admin.ts`, `components/`, `routes.ts`, `events.ts` e `i18n.json`.
2. En `index.ts` exporta un `ModuleDefinition` (`src/core/modules.ts`). `isVisible()` devuelve
   `true` solo si el módulo está habilitado y tiene contenido publicado.
3. Añádelo a la lista de `src/modules/index.ts`.

El núcleo solo genera rutas, menú, portada, sitemap y JSON-LD de los módulos visibles.
Los módulos con `audience: 'admin'` son herramientas internas y nunca aparecen en la web.
