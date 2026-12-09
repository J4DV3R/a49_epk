# ADR 0002 · Decisiones del usuario y resolución de riesgos

- **Estado**: aceptada.
- **Fecha**: 2026-12-08.
- **Origen**: decisiones del usuario y del orquestador sobre los riesgos R-01 a R-22 de `docs/backlog.md` (versión de la oleada 0). Este ADR complementa al 0001. Donde se contradicen, manda este ADR.
- Las marcas **[JP]** son concreciones del jefe de proyecto dentro de una decisión ya tomada. Se pueden cambiar sin otro ADR si el orquestador lo pide.

## 1. Decisiones del usuario

### 1.1 Correo pospuesto (no hay dominio)
**Contexto**: Resend necesita un dominio verificado (R-10) y el dominio está aplazado.

**Decisión**:
- **Adaptador nulo**: `MailAdapter` tiene una implementación nula (patrón Null Object): `NullMailAdapter` escribe en el log y no envía nada. Junto a ella hay un adaptador de prueba en memoria para los tests. El adaptador de Resend no se construye hasta que haya dominio.
- **Especificación de capacidades**: `src/core/capabilities.ts` expone `capabilities.mail`, que hoy vale `false` (se calcula a partir del entorno). La consultan los `isVisible()`. Con `mail = false`:
  - Se ocultan la newsletter, el formulario de contacto y el formulario de contratación. Siguen construyéndose y probándose con el adaptador de prueba.
  - Siguen visibles el botón "Ver correo" y las redes, de modo que la página de contacto sí existe.
- **Cuentas sin correo**:
  - **Primeras cuentas**: se crean con un comando de bootstrap, `npm run admin:bootstrap`. El comando crea una invitación de admin e imprime el enlace; contraseña y 2FA se configuran con el flujo normal de invitación. **[JP]**
  - **Invitaciones**: generan un enlace de un solo uso (48 h) que el panel muestra al admin para que lo entregue en mano. Abrirlo cuenta como verificación provisional. El estado de la verificación queda guardado en `users` (`provisional` | `verified`). **[JP]**
  - **Contraseña olvidada**: no hay "olvidé mi contraseña" pública. El admin genera un enlace de restablecimiento de un solo uso (30 min) y lo entrega en mano. Al usarlo, se cierran todas las sesiones de ese usuario.
  - **2FA perdido**: si alguien pierde el TOTP y también los códigos de recuperación, el admin borra la cuenta y lo vuelve a invitar. **[JP]**
- **Avisos por correo** (dispositivo nuevo, cambio de contraseña): se emiten como eventos y pasan por el `NullMailAdapter`. Quedan registrados en la auditoría.
- **Cuando haya dominio**: se añade el adaptador de Resend y `capabilities.mail` pasa a `true`. La verificación real y los avisos se activan sin cambiar los módulos.

**Consecuencias**:
- RF-12, RF-13 (formulario), RF-23, RF-32 y RF-33 se construyen y se prueban, pero no se ven en producción hasta que haya dominio.
- RF-31 y RNF-06 funcionan de forma degradada: la verificación del correo es provisional y los avisos no salen.
- CU-06, CU-07, CU-11 y CU-16 (aviso por newsletter) solo se prueban en e2e con el adaptador de prueba.

### 1.2 Archivos del panel en el repositorio, no en R2
**Decisión**:
- **Adaptador**: `StorageAdapter` con la implementación `GitHubRepoStorage`. Cada subida hace un commit mediante la API de contenidos de GitHub, con un token fine-grained limitado a este repositorio (solo `contents: write`).
- **Variables de entorno**:
  - Se quitan R2 y todas las `R2_*`.
  - Se añaden `GITHUB_TOKEN` y `GITHUB_REPO`.
  - **[JP]** Se añade también `GITHUB_BRANCH` (por defecto `main`), para que las vistas previas no escriban en producción.
- **Rutas** **[JP]**:
  - Imágenes: `src/assets/media/<aaaa>/<id>-<slug>.<ext>`. Tienen que estar en `src/`, porque Astro no procesa con `<Picture>` lo que está en `public/`.
  - Documentos (PDF del dossier, rider, stage plot, hospitality): `public/media/docs/<slug>-v<versión>.<ext>`, que se sirven tal cual.
  - Los metadatos (alt `{es, en}`, crédito, versión, fecha) se guardan en la BD (`media`, `epk_assets`) y apuntan a la ruta.
  - Las imágenes que ya existen siguen en `public/img/` sin cambios (no se cambian fotos).
- **Subida**: el navegador reduce la imagen antes de enviarla (canvas, por debajo de unos 4 MB) para no pasar del límite de ~4,5 MB por petición de Vercel.
- **Variantes**: las genera Astro con `<Picture>` y `sharp` en el build. `sharp` no se usa en tiempo de ejecución.
- **Seguridad del token** **[JP]**:
  - `GitHubRepoStorage` solo escribe bajo `src/assets/media/` y `public/media/docs/`.
  - Comprueba la extensión con una lista blanca y el tipo real del contenido.
  - Nunca sobrescribe archivos: el nombre lleva un id único.
- **Despliegue** **[JP]**:
  - Los commits de media llevan el prefijo `media:` y una regla de `ignoreCommand` en `vercel.json` evita que cada uno dispare un build.
  - Solo publica el deploy hook (con el límite de §2, R-09). Ese build parte del último `main` y, por tanto, incluye la media ya subida. Así hay un único camino de publicación.
  - La regla se valida en WP3. Si Vercel no permite filtrar así, cada subida despliega y el deploy hook se salta cuando hubo un commit de media hace menos de 60 s.
- **Sincronización de `main` y `develop`** **[JP]**:
  - El orquestador hace merge de `main` en `develop` al empezar cada oleada y antes de cada integración en `main`. Nunca hay rebase ni reescritura.
  - Ningún agente toca `src/assets/media/` ni `public/media/docs/`: solo escribe el panel, y así no hay conflictos.
  - Las ramas `feat/*` reciben esos archivos al hacer merge de `develop`.
- **ZIP del kit de prensa** (R-13): se genera en el build a partir de los archivos del repo, como endpoint estático.

**Consecuencias**:
- Desaparecen una cuenta (R2) y el problema del método de pago (R-11).
- El repositorio crece con cada foto.
- El token de escritura es un activo sensible (R-24).
- Los archivos que no se pueden reducir en el navegador (PDF) siguen limitados a ~4,5 MB (R-23).

### 1.3 Textos nuevos
**Decisión**:
- **Quién**: los textos nuevos (formularios, consentimientos, correos, panel, legales) los redacta Claude y el usuario los aprueba. Ningún texto nuevo se publica sin aprobación.
- **Borradores**: viven en `docs/textos-pendientes.md`, con una sección por WP. Cada WP escribe solo en la suya, para que no haya conflictos. Cada fila lleva la clave i18n, el archivo, el texto propuesto, el uso y el estado.
- **Estados**: `pendiente`, `aprobado USR AAAA-MM-DD` o `rechazado`. Solo el orquestador, con lo que dice el usuario, cambia un estado a aprobado.
- **Durante el desarrollo**: el texto propuesto puede estar en los `i18n.json`.
- **Control** **[JP]**: un test de `src/core/i18n/` (WP2) cruza las claves de los `i18n.json` con `docs/textos-pendientes.md`. Cuando se ejecuta para integrar en `main` (pull request a `main` o `RELEASE=1`), falla si alguna clave en uso no está aprobada y no tiene fuente en `docs/fuentes.md`.

### 1.4 Hito 1
**Decisión**:
- **Portada**: la web nueva en Astro tiene una portada **idéntica a la web actual de una página**, con todas sus secciones, el menú y los datos estructurados.
- **Producción**: solo va la parte estática. El backend no se publica hasta el MVP.
- **Páginas separadas**: llegan en el MVP (WP13), con un mapa de textos que el usuario aprueba antes (ver §3).

**[JP] Interpretación de "menú incluido"**:
- En el Hito 1 la web conserva las rayas laterales actuales y añade el menú a pantalla completa.
- El menú lista las secciones de la portada como anclas.
- En el MVP, el mismo componente lista las páginas de los módulos visibles.
- Pendiente de confirmar por el usuario.

**[JP] Cómo se deja fuera el backend**:
- Un interruptor `BACKEND_ENABLED` (WP3) hace que el middleware responda 404 en `/api/*` y `/admin/*` mientras valga `false`.
- En producción no se definen las variables del backend hasta el MVP.
- QA comprueba los 404 en el build del Hito 1.
- Alternativa: cortar una rama de release desde `develop` antes de integrar WP3 y WP4. Se descarta porque obliga a mantener dos líneas.

## 2. Decisiones del orquestador sobre los riesgos

| Riesgo | Decisión |
|---|---|
| R-01 | El pulido de fluidez es **WP12** (`feat/wp12-fluidez`, A, oleada 4). |
| R-02 | B escribe las semillas en WP2; el verificador las comprueba. |
| R-03 | Sustituido por §1.4: Hito 1 de una página; el mapa de páginas para el MVP está en §3. |
| R-04, R-05 | C hace en WP4 las pantallas mínimas de acceso y la API del panel. |
| R-04b | No se generan fichas de miembro sin bio individual: `isVisible` por elemento. |
| R-06 | Las tablas de Drizzle son la fuente. La Zod base sale de ellas con `drizzle-zod` y el `schema.ts` del módulo la refina (localizados, límites, mensajes). **RNF-11 queda así**: "TypeScript estricto. Las tablas de Drizzle son la única fuente del modelo; de ellas sale la Zod base con `drizzle-zod`, y el esquema del módulo la refina y es la única fuente de validación y formularios. Un módulo nuevo (incluidos los internos) = una carpeta + su registro". |
| R-07 | Plazos y piezas nuevas en §2.1. |
| R-08 | CSRF: comprobación de `Origin` y `Sec-Fetch-Site`, más un token sincronizador guardado en la fila de sesión y enviado en la cabecera `X-CSRF-Token`. Sin segunda cookie. |
| R-09 | Sin debounce. Como mucho una publicación cada 60 s, con la marca `settings.last_publish_at`. Si se guarda dentro de esa ventana, el panel muestra "cambios sin publicar" (`settings.last_change_at > last_publish_at`) y el botón "Publicar ahora". El cron diario basta para pasar los conciertos a anteriores. |
| R-10, R-11 | Resueltos por §1.1 y §1.2. |
| R-12 | Resuelto por §1.3. Contratación es un módulo propio (`booking`) visible solo con `capabilities.mail`. **[JP]** |
| R-13 | El ZIP del kit se genera al publicar a partir de los archivos del repo. |
| R-14 | Ver la matriz de permisos en §2.2. |
| R-15 | CSP con hashes mediante `security.csp` de Astro, si es compatible con `ClientRouter`. Si no lo es, se usan View Transitions nativas entre documentos (CSS `@view-transition`, sin JS) y prefetch de Astro con hash. Ese compromiso se documenta en WP1/WP5 y se cierra en WP11. Preact solo en `/admin`. |
| R-16 | La confirmación de la newsletter es una página (`/newsletter/confirmar`) con un botón que hace POST. Baja en un clic por POST (RFC 8058); el GET muestra una página con botón. |
| R-17 | `EmbedFacade` queda latente hasta que haya un vídeo. |
| R-18 | En el Hito 1 solo sale la parte estática (ver §1.4). |
| R-19 | El listado se queda como está: cartel, fecha, sala, ciudad y Entradas si es futuro. La ficha muestra cartel, fecha, hora de puertas, sala y ciudad (con mapa si hay dirección), bandas del cartel y Entradas si es futuro. Setlist, crónica y galería solo si existen. No se muestran precios de conciertos pasados. |
| R-20, R-22 | Quedan como riesgos documentados. La URL canónica sale solo de `site.ts`, también en `astro.config`. |
| R-21 | Los textos de interfaz en inglés también los escribe la banda. |

### 2.1 Modelo de datos y conservación (R-07)

| Pieza | Decisión |
|---|---|
| `sessions.state` | `pending_2fa` \| `active`. Una sesión `pending_2fa` solo sirve para `/api/auth/2fa` y caduca a los 10 min **[JP]**. Al pasar a `active` se rota el id. |
| `suppression_list` | `email_hash`, `created_at`. Se añade al darse de baja. Impide volver a dar de alta sin un nuevo consentimiento. |
| "Dispositivo nuevo" | Combinación navegador/SO que no aparece en las sesiones del usuario de los últimos 90 días. Como las sesiones caducadas se purgan a los 30 días, se añade `known_devices` (`user_id`, `ua_summary`, `last_seen_at`), que se purga a los 90 días sin uso **[JP]**. |
| `users` | Nuevo campo con el estado de verificación del correo: `provisional` \| `verified` (§1.1). |

| Dato | Plazo |
|---|---|
| Suscriptor `pending` | 7 días |
| Suscriptor dado de baja | Se borra; queda el hash en `suppression_list` |
| `audit_log` | 12 meses |
| Sesiones caducadas | 30 días |
| Sesión `pending_2fa` | 10 min de validez **[JP]**; se purga con las caducadas |
| `known_devices` | 90 días sin uso **[JP]** |
| `rate_limits` | 24 h |
| `altcha_used` | 24 h |
| `invitations` | 48 h de validez; se purgan a los 30 días |
| `password_resets` | 30 min de validez; se purgan a los 30 días |
| `recovery_codes` | Mientras exista la cuenta; se sustituyen al regenerarlos **[JP]** |
| Usuario borrado | A los 30 días se borra la fila y la auditoría queda seudonimizada (`user_id` sustituido por un seudónimo) |
| Mensajes de contacto y contratación | No se guardan |

### 2.2 Matriz de permisos (R-14)

| Acción | Editor | Admin |
|---|---|---|
| CRUD de contenido de los módulos | Sí | Sí |
| Media (subir, editar metadatos, borrar) | Sí | Sí |
| Publicar ahora | Sí | Sí |
| Activar, desactivar y ordenar módulos | No | Sí |
| Usuarios: invitar, cambiar rol, borrar, restablecimiento asistido | No | Sí |
| Consultar la auditoría | No | Sí |
| Suscriptores: ver, exportar, borrar | No | Sí **[JP]** |
| Enviar aviso por newsletter | No | Sí |
| Mis sesiones y borrar mi cuenta | Sí | Sí |

## 3. Propuesta de mapa de textos a páginas (MVP, WP13)

Propuesta para que el usuario la apruebe antes de WP13. Los textos no cambian: solo se mueven. Las referencias son de `docs/fuentes.md` §2.

| Texto actual | Página en el MVP | Notas |
|---|---|---|
| Portada (logo + "Desliza") | `/` | Igual que hoy. |
| Cierre "Nos vemos en directo", con la línea del próximo concierto, Entradas y Síguenos | `/`, debajo de la portada | Es el bloque automático "próximo concierto" (RF-01). La línea y Entradas solo salen si hay concierto futuro. |
| "Última noticia" | `/` | Solo cuando haya noticias (no las hay). |
| La banda (§2.2) | `/banda` | Primera sección; foto `banda-directo`. |
| Seis formas de entender la música (§2.3) | `/banda` | Foto `directo-escenario`. |
| Un sonido en construcción (§2.4) | `/banda` | Foto `grupo-bosque-sentados`. |
| Del ensayo al escenario + instrumentos + retratos (§2.5) | `/banda` | Retratos 4:5 B/N. Sin fichas individuales (R-04b). |
| El primer paso (§2.6): texto, fecha y lugar, foto | **Opción A (propuesta)**: ficha `/conciertos/<malandar-2026-05-01>` como crónica. **Opción B**: al final de `/banda`, como hoy. | Con la opción A, `/banda` termina en los retratos y la ficha de Malandar enlaza a la prensa. |
| Cita de Bolosur con su atribución | `/prensa` (mención: título, cita, enlace) | Con la opción A, la cita aparece también en la crónica de Malandar; con la B, en `/banda` y en `/prensa`. |
| Conciertos: Próximos y Anteriores (§2.7) | `/conciertos` | Listado igual que hoy; cada cartel lleva a su ficha. |
| Contacto y contratación (§2.8): texto, Instagram, TikTok, Linktree, "Ver correo", foto | `/contacto` | Los formularios se añaden solo cuando `capabilities.mail` sea `true`. |
| Etiquetas de las rayas laterales (§2.10) | Las de las secciones de cada página | `/banda`: La banda, Seis formas, Sonido, Del ensayo al escenario. |
| Redes y legal | Pie mínimo | El enlace de idioma no sale mientras no haya páginas en inglés. |

## 4. Otras decisiones registradas
- **Versiones**: el diseño decía Astro 5. WP0 usa Astro 7.4 y TypeScript 6. Se acepta: es la versión estable actual y aporta `security.csp`. La arquitectura no cambia.
- **`order` en `ModuleDefinition`**: es el orden por defecto. El orden guardado en `settings` desde el panel (RF-44) tiene prioridad.
- **`regions: ["fra1"]` en `vercel.json`** y **`.gitattributes` con `eol=lf`**: se aceptan.

## 5. Respuestas del usuario (2026-12-08, tras la oleada 0)
- **Mapa de páginas (§3)**: aprobado tal cual.
- **"El primer paso"**: opción A. Va como crónica en la ficha del concierto de Malandar (1/5/2026), con enlace a la reseña en `/prensa`. `/banda` termina en los retratos.
  - **Cambio (2026-12-09, tras probar los flujos)**: pasa a la opción B. La ficha de un concierto no lleva crónica; "El primer paso" va al final de `/banda`, con su raya lateral, la cita de Bolosur y el enlace a `/prensa`.
  - En la misma revisión: el cartel del listado de conciertos lleva a la ficha y solo se amplía dentro de ella; los calendarios se ofrecen en Google Calendar y en otras aplicaciones (`.ics` y `webcal://`); `/prensa` muestra junto a cada mención una foto de la banda que aparece en el artículo (`press.photo_id`).
- **Navegación del Hito 1 (R-29)**: confirmado. Rayas laterales actuales más menú a pantalla completa, que mientras haya una sola página lleva a las anclas de las secciones y después a las páginas.
- **Dudas de `docs/fuentes.md` §8 (R-30)**: vale lo que ya está publicado en la web actual (`main`). Lo que no consta en ninguna fuente (hora de inicio, fotógrafos, direcciones de las salas, organizadores no deducidos, bios individuales…) no se muestra ni se añade al JSON-LD. Las dudas quedan abiertas para cuando el usuario quiera revisarlas, pero no bloquean WP6 ni WP13.
  - Sala del 1/5: "Sala Malandar", como en la web.
  - Orden de miembros: el de los retratos y el JSON-LD.
  - Rol de Nico: "Teclados", como la etiqueta.
  - Año de los conciertos: 2026, como en la web.
  - `startDate`: lleva la fecha con la hora de puertas solo como `doorTime`. Si no hay hora de inicio, `startDate` va solo con la fecha.
