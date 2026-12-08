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
