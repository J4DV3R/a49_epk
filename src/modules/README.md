# Módulos

Un módulo = una carpeta (RNF-11). Se registra solo: no hay que editar ningún archivo común.

1. Crea `src/modules/<clave>/`. La clave es el nombre de la carpeta: minúsculas, números y
   guiones, empezando por letra (`concerts`, `press-kit`). Se usa en URL y en `settings`.
2. Añade `index.ts`, que exporta por defecto su definición:

   ```ts
   import { defineModule } from '@core/modules';

   export default defineModule({ key: '<clave>', audience: 'public', order: 10, … });
   ```

3. Según lo que necesite, añade `schema.ts`, `repository.ts`, `jsonld.ts`, `admin.ts`,
   `components/`, `routes.ts`, `events.ts` e `i18n.json` (claves `<clave>.*`, con la forma
   `{ "es": { … }, "en": { … } }`).

`src/modules/index.ts` descubre las carpetas con `import.meta.glob('./*/index.ts')`.

- `isVisible()` devuelve `true` solo si hay contenido publicado y las capacidades que el módulo
  necesite (`capabilities.mail`, por ejemplo). La activación y el orden los aplica el registro
  a partir de `settings` (RF-44); `order` es el orden por defecto.
- El núcleo solo genera rutas, menú, portada, sitemap y JSON-LD de los módulos visibles.
- Los módulos con `audience: 'admin'` son herramientas internas y nunca aparecen en la web.

## Páginas (WP13)

Un módulo publica sus páginas con `pages({ locale })`: cada una lleva su ruta (`routes.ts`, una
`PageRoute` por idioma), sus parámetros, sus datos y la vista que se carga al generarla:

```ts
async pages({ locale }) {
  return [
    { route: CONCERTS_ROUTE, nav: 'ui.nav.concerts', load: () => import('./components/PageConcerts.astro') },
    ...concerts.map((c) => ({ route: CONCERT_ROUTE, params: { slug: c.slug }, data: c, load: … })),
  ];
}
```

- `src/pages/[...lang]/[...path].astro` genera solo las páginas de los módulos visibles y en los
  idiomas en que existen (sin `content` en la ruta, solo en español).
- `nav` (clave `ui.nav.*`) pone la página en el menú y en el pie; las fichas no lo llevan.
- Las páginas entran solas en el sitemap. Las vistas usan `SiteLayout` (menú, pie con la
  navegación sin JS y `BreadcrumbList`) y `pageView()` de `@core/content/view` para textos e
  imágenes.
