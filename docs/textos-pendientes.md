# Textos nuevos pendientes de aprobación

Textos que no están en el dossier ni en la web actual (`docs/fuentes.md`) y que el MVP necesita: formularios, consentimientos, correos, panel, legales y 404. Los redacta Claude y los aprueba el usuario (ADR-0002 §1.3).

## Reglas
- Cada WP escribe **solo en su sección**, para evitar conflictos entre ramas en paralelo.
- Una fila por clave i18n. El texto propuesto puede estar ya en el `i18n.json` mientras se desarrolla.
- **Estado**:
  - `pendiente`: propuesto, sin revisar;
  - `aprobado USR AAAA-MM-DD`: lo aprobó el usuario; solo lo escribe el orquestador;
  - `rechazado`: se retira la clave o se propone otro texto en una fila nueva.
- Si el usuario cambia el texto, se sustituye en la fila y en el `i18n.json`, y el estado pasa a `aprobado` con su fecha.
- El test de aprobación de `src/core/i18n/` (WP2) falla al integrar en `main` (`RELEASE=1`) si alguna clave en uso no está aprobada aquí y no tiene fuente en `docs/fuentes.md`.
- Los textos en inglés no se proponen: los escribe la banda.

Formato de cada sección:

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP1 · UI y cliente

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `ui.skip` | `src/ui/i18n.json` | Ir al contenido | Enlace de salto al contenido principal, visible solo al recibir el foco con el teclado (`SkipLink`) | aprobado USR 2026-12-09 |
| `ui.menu.label` | `src/ui/i18n.json` | Menú | Nombre accesible del botón que abre el menú a pantalla completa (`Menu`) | aprobado USR 2026-12-09 |
| `ui.copy.action` | `src/ui/i18n.json` | Copiar | Botón de copiar al portapapeles (bio del EPK, `CopyButton`) | aprobado USR 2026-12-09 |
| `ui.copy.done` | `src/ui/i18n.json` | Copiado | Confirmación tras copiar, anunciada a los lectores de pantalla (`CopyButton`) | aprobado USR 2026-12-09 |

## WP4 · Cuentas y seguridad

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `auth.brandLabel` | `src/core/i18n/es.json` | Panel de administración | Eyebrow de las pantallas de acceso al panel | aprobado USR 2026-12-09 |
| `auth.login.title` | `src/core/i18n/es.json` | Acceder | Título de `/admin/login` | aprobado USR 2026-12-09 |
| `auth.login.email` | `src/core/i18n/es.json` | Correo electrónico | Etiqueta del campo correo en `/admin/login` | aprobado USR 2026-12-09 |
| `auth.login.password` | `src/core/i18n/es.json` | Contraseña | Etiqueta del campo contraseña en `/admin/login` | aprobado USR 2026-12-09 |
| `auth.login.submit` | `src/core/i18n/es.json` | Continuar | Botón de envío de `/admin/login` | aprobado USR 2026-12-09 |
| `auth.login.forgotHint` | `src/core/i18n/es.json` | Si olvidaste la contraseña o perdiste el segundo factor, pide a una persona administradora un enlace de restablecimiento o una nueva invitación. | Ayuda en `/admin/login` mientras no haya correo (`capabilities.mail` en `false`) | aprobado USR 2026-12-09 |
| `auth.twoFactor.title` | `src/core/i18n/es.json` | Verificación en dos pasos | Título de `/admin/2fa` | aprobado USR 2026-12-09 |
| `auth.twoFactor.intro` | `src/core/i18n/es.json` | Introduce el código de 6 dígitos de tu aplicación de autenticación. | Instrucción de `/admin/2fa` | aprobado USR 2026-12-09 |
| `auth.twoFactor.code` | `src/core/i18n/es.json` | Código de 6 dígitos o código de recuperación | Etiqueta del campo de verificación 2FA en `/admin/2fa` | aprobado USR 2026-12-09 |
| `auth.twoFactor.useRecovery` | `src/core/i18n/es.json` | Usar un código de recuperación de un solo uso | Casilla para introducir un código de recuperación en `/admin/2fa` | aprobado USR 2026-12-09 |
| `auth.twoFactor.submit` | `src/core/i18n/es.json` | Verificar y entrar | Botón de envío de `/admin/2fa` | aprobado USR 2026-12-09 |
| `auth.invite.title` | `src/core/i18n/es.json` | Configurar cuenta | Título de `/admin/invitacion` | aprobado USR 2026-12-09 |
| `auth.invite.invalid` | `src/core/i18n/es.json` | Esta invitación no es válida o ha caducado. Pide un enlace nuevo a quien administra el panel. | Aviso en `/admin/invitacion` con token ausente o caducado | aprobado USR 2026-12-09 |
| `auth.invite.welcome` | `src/core/i18n/es.json` | Cuenta para {name} ({email}) con rol {role}. | Resumen de la cuenta invitada en `/admin/invitacion` | aprobado USR 2026-12-09 |
| `auth.invite.stepTotp` | `src/core/i18n/es.json` | Escanea este código QR con tu aplicación de autenticación o introduce la clave manualmente. | Instrucción de configuración TOTP en `/admin/invitacion` | aprobado USR 2026-12-09 |
| `auth.invite.manualSecret` | `src/core/i18n/es.json` | Clave manual | Etiqueta de la clave Base32 en `/admin/invitacion` | aprobado USR 2026-12-09 |
| `auth.invite.password` | `src/core/i18n/es.json` | Contraseña nueva (mínimo 12 caracteres) | Campo contraseña en `/admin/invitacion` y `/admin/restablecer` | aprobado USR 2026-12-09 |
| `auth.invite.passwordConfirm` | `src/core/i18n/es.json` | Repite la contraseña | Campo confirmación de contraseña en `/admin/invitacion` y `/admin/restablecer` | aprobado USR 2026-12-09 |
| `auth.invite.totpCode` | `src/core/i18n/es.json` | Código de 6 dígitos para confirmar | Campo de confirmación TOTP al aceptar invitación | aprobado USR 2026-12-09 |
| `auth.invite.submit` | `src/core/i18n/es.json` | Crear cuenta y acceder | Botón de envío de `/admin/invitacion` | aprobado USR 2026-12-09 |
| `auth.invite.recoveryTitle` | `src/core/i18n/es.json` | Guarda estos 10 códigos de recuperación | Título tras aceptar la invitación | aprobado USR 2026-12-09 |
| `auth.invite.recoveryWarning` | `src/core/i18n/es.json` | Solo se muestran una vez. Guárdalos en un lugar seguro por si pierdes tu aplicación de autenticación. | Advertencia junto a los códigos de recuperación | aprobado USR 2026-12-09 |
| `auth.invite.goAdmin` | `src/core/i18n/es.json` | Ir al panel | Enlace al panel tras aceptar la invitación | aprobado USR 2026-12-09 |
| `auth.reset.title` | `src/core/i18n/es.json` | Restablecer contraseña | Título de `/admin/restablecer` | aprobado USR 2026-12-09 |
| `auth.reset.invalid` | `src/core/i18n/es.json` | Este enlace de restablecimiento no es válido o ha caducado. Pide otro a una persona administradora. | Aviso en `/admin/restablecer` con token ausente o caducado | aprobado USR 2026-12-09 |
| `auth.reset.intro` | `src/core/i18n/es.json` | Elige una contraseña nueva para {email}. Al guardarla se cerrarán todas las sesiones abiertas. | Instrucción en `/admin/restablecer` | aprobado USR 2026-12-09 |
| `auth.reset.submit` | `src/core/i18n/es.json` | Guardar contraseña | Botón de envío de `/admin/restablecer` | aprobado USR 2026-12-09 |
| `auth.reset.done` | `src/core/i18n/es.json` | Contraseña actualizada y sesiones cerradas. Ya puedes volver a acceder. | Confirmación tras restablecer contraseña | aprobado USR 2026-12-09 |
| `auth.reset.goLogin` | `src/core/i18n/es.json` | Ir al acceso | Enlace a `/admin/login` tras restablecer | aprobado USR 2026-12-09 |
| `auth.admin.title` | `src/core/i18n/es.json` | Panel de administración | Título provisional de `/admin` hasta WP7 | aprobado USR 2026-12-09 |
| `auth.admin.signedIn` | `src/core/i18n/es.json` | Sesión iniciada como {name} ({email}), rol {role}. | Resumen de sesión en `/admin` | aprobado USR 2026-12-09 |
| `auth.admin.logout` | `src/core/i18n/es.json` | Cerrar sesión | Botón de cierre de sesión en `/admin` | aprobado USR 2026-12-09 |
| `auth.error.mismatch` | `src/core/i18n/es.json` | Las contraseñas no coinciden. | Error al no coincidir las dos contraseñas | aprobado USR 2026-12-09 |
| `auth.error.weakPassword` | `src/core/i18n/es.json` | La contraseña debe tener al menos 12 caracteres. | Error cuando la contraseña no cumple el mínimo | aprobado USR 2026-12-09 |
| `auth.error.compromisedPassword` | `src/core/i18n/es.json` | Esa contraseña aparece en filtraciones públicas. Elige otra. | Error cuando k-anonimato detecta contraseña comprometida | aprobado USR 2026-12-09 |
| `auth.error.invalidCredentials` | `src/core/i18n/es.json` | No se pudo verificar el acceso. Revisa los datos e inténtalo de nuevo. | Error genérico ante credenciales o código incorrectos | aprobado USR 2026-12-09 |
| `auth.error.rateLimited` | `src/core/i18n/es.json` | Demasiados intentos seguidos. Espera unos minutos antes de volver a intentarlo. | Error cuando el rate limit devuelve 429 | aprobado USR 2026-12-09 |
| `auth.error.generic` | `src/core/i18n/es.json` | No se ha podido completar la acción. Inténtalo de nuevo. | Error genérico en fallos inesperados del cliente | aprobado USR 2026-12-09 |

## WP5 · Portada de una página

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `ui.notFound.title` | `src/ui/i18n.json` | Página no encontrada | Título de la página de error 404 (`404.astro`) | aprobado USR 2026-12-09 |
| `ui.notFound.body` | `src/ui/i18n.json` | La página que buscas no existe o ha cambiado de dirección. | Mensaje explicativo de la página de error 404 (`404.astro`) | aprobado USR 2026-12-09 |
| `ui.notFound.back` | `src/ui/i18n.json` | Volver al inicio | Botón de regreso a la portada en la página 404 (`404.astro`) | aprobado USR 2026-12-09 |

## WP7 · Panel

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `panel.nav.label` | `src/core/i18n/es.json` | Secciones del panel | Etiqueta accesible del menú del panel | aprobado USR 2026-12-09 |
| `panel.nav.overview` | `src/core/i18n/es.json` | Resumen | Enlace a la portada del panel | aprobado USR 2026-12-09 |
| `panel.nav.media` | `src/core/i18n/es.json` | Media | Enlace a la biblioteca de archivos y subida | aprobado USR 2026-12-09 |
| `panel.nav.account` | `src/core/i18n/es.json` | Mi cuenta | Enlace a sesiones abiertas y baja de cuenta | aprobado USR 2026-12-09 |
| `panel.nav.modules` | `src/core/i18n/es.json` | Módulos | Enlace de solo admin a activación y orden | aprobado USR 2026-12-09 |
| `panel.nav.users` | `src/core/i18n/es.json` | Usuarios | Enlace de solo admin a gestión de cuentas | aprobado USR 2026-12-09 |
| `panel.nav.audit` | `src/core/i18n/es.json` | Auditoría | Enlace de solo admin al registro de cambios | aprobado USR 2026-12-09 |
| `panel.publish.pending` | `src/core/i18n/es.json` | Hay cambios sin publicar | Indicador de cambios posteriores a la última publicación | aprobado USR 2026-12-09 |
| `panel.publish.upToDate` | `src/core/i18n/es.json` | La web está publicada al día | Indicador cuando no hay cambios pendientes | aprobado USR 2026-12-09 |
| `panel.publish.last` | `src/core/i18n/es.json` | Última publicación | Etiqueta de fecha de última publicación | aprobado USR 2026-12-09 |
| `panel.publish.never` | `src/core/i18n/es.json` | Sin registros | Valor si no consta ninguna publicación previa | aprobado USR 2026-12-09 |
| `panel.publish.now` | `src/core/i18n/es.json` | Publicar ahora | Botón para lanzar la reconstrucción de la web | aprobado USR 2026-12-09 |
| `panel.publish.running` | `src/core/i18n/es.json` | Publicando... | Texto del botón mientras se lanza el deploy hook | aprobado USR 2026-12-09 |
| `panel.publish.ok` | `src/core/i18n/es.json` | Publicación solicitada. | Confirmación al lanzar la publicación | aprobado USR 2026-12-09 |
| `panel.publish.throttled` | `src/core/i18n/es.json` | Espera un minuto entre publicaciones. | Aviso del límite de 60 s entre publicaciones | aprobado USR 2026-12-09 |
| `panel.publish.failed` | `src/core/i18n/es.json` | No se pudo lanzar la publicación. | Error si falla el deploy hook | aprobado USR 2026-12-09 |
| `panel.common.loading` | `src/core/i18n/es.json` | Cargando... | Indicador de carga en listados del panel | aprobado USR 2026-12-09 |
| `panel.common.save` | `src/core/i18n/es.json` | Guardar | Botón guardar formulario del panel | aprobado USR 2026-12-09 |
| `panel.common.saving` | `src/core/i18n/es.json` | Guardando... | Estado del botón mientras guarda | aprobado USR 2026-12-09 |
| `panel.common.saved` | `src/core/i18n/es.json` | Cambios guardados. | Confirmación tras guardar en el panel | aprobado USR 2026-12-09 |
| `panel.common.new` | `src/core/i18n/es.json` | Nuevo registro | Botón de alta en listados de módulo | aprobado USR 2026-12-09 |
| `panel.common.edit` | `src/core/i18n/es.json` | Editar | Botón de edición en listados | aprobado USR 2026-12-09 |
| `panel.common.delete` | `src/core/i18n/es.json` | Borrar | Botón de borrado en listados/formularios | aprobado USR 2026-12-09 |
| `panel.common.confirmDelete` | `src/core/i18n/es.json` | Confirmar borrado | Segunda confirmación antes de borrar | aprobado USR 2026-12-09 |
| `panel.common.cancel` | `src/core/i18n/es.json` | Cancelar | Cancelar confirmación de borrado | aprobado USR 2026-12-09 |
| `panel.common.back` | `src/core/i18n/es.json` | Volver al listado | Enlace de regreso desde el formulario del módulo | aprobado USR 2026-12-09 |
| `panel.common.empty` | `src/core/i18n/es.json` | No hay elementos todavía. | Estado vacío en listados del panel | aprobado USR 2026-12-09 |
| `panel.common.status` | `src/core/i18n/es.json` | Estado | Columna de estado publicado/borrador | aprobado USR 2026-12-09 |
| `panel.common.open` | `src/core/i18n/es.json` | Abrir | Enlace de tarjetas del resumen del panel | aprobado USR 2026-12-09 |
| `panel.status.published` | `src/core/i18n/es.json` | Publicado | Etiqueta de estado publicado | aprobado USR 2026-12-09 |
| `panel.status.draft` | `src/core/i18n/es.json` | Borrador | Etiqueta de estado borrador | aprobado USR 2026-12-09 |
| `panel.eventStatus.scheduled` | `src/core/i18n/es.json` | Programado | Estado de concierto programado | aprobado USR 2026-12-09 |
| `panel.eventStatus.cancelled` | `src/core/i18n/es.json` | Cancelado | Estado de concierto cancelado | aprobado USR 2026-12-09 |
| `panel.eventStatus.postponed` | `src/core/i18n/es.json` | Pospuesto | Estado de concierto pospuesto | aprobado USR 2026-12-09 |
| `panel.eventStatus.rescheduled` | `src/core/i18n/es.json` | Reprogramado | Estado de concierto reprogramado | aprobado USR 2026-12-09 |
| `panel.eventStatus.moved_online` | `src/core/i18n/es.json` | En línea | Estado de concierto en línea | aprobado USR 2026-12-09 |
| `panel.role.admin` | `src/core/i18n/es.json` | Administración | Nombre visible del rol admin | aprobado USR 2026-12-09 |
| `panel.role.editor` | `src/core/i18n/es.json` | Edición | Nombre visible del rol editor | aprobado USR 2026-12-09 |
| `panel.error.forbidden` | `src/core/i18n/es.json` | No tienes permiso para realizar esta acción. | Error 403 en peticiones del panel | aprobado USR 2026-12-09 |
| `panel.error.conflict` | `src/core/i18n/es.json` | No se puede completar porque entra en conflicto con otro registro. | Error 409 en operaciones del panel | aprobado USR 2026-12-09 |
| `panel.error.invalid` | `src/core/i18n/es.json` | Revisa los campos marcados antes de guardar. | Error 400 de validación Zod en el panel | aprobado USR 2026-12-09 |
| `panel.overview.title` | `src/core/i18n/es.json` | Resumen del panel | Título de `/admin` con sesión iniciada | aprobado USR 2026-12-09 |
| `panel.overview.intro` | `src/core/i18n/es.json` | Gestiona el contenido, la media y las opciones de publicación de la web. | Introducción de `/admin` | aprobado USR 2026-12-09 |
| `panel.module.itemLabel` | `src/core/i18n/es.json` | Elemento | Columna principal en listados genéricos | aprobado USR 2026-12-09 |
| `panel.module.actions` | `src/core/i18n/es.json` | Acciones del módulo | Agrupación de acciones declaradas en `admin.ts` | aprobado USR 2026-12-09 |
| `panel.module.actionDone` | `src/core/i18n/es.json` | Acción ejecutada. | Confirmación de acción genérica del módulo | aprobado USR 2026-12-09 |
| `panel.module.listHint` | `src/core/i18n/es.json` | Una entrada por línea. | Ayuda de campos de lista (cartel, repertorio) | aprobado USR 2026-12-09 |
| `panel.module.fieldInvalid` | `src/core/i18n/es.json` | Valor no válido. | Mensaje bajo campos devueltos como inválidos | aprobado USR 2026-12-09 |
| `panel.module.newTitle` | `src/core/i18n/es.json` | Nuevo · {module} | Título al crear un registro de módulo | aprobado USR 2026-12-09 |
| `panel.module.editTitle` | `src/core/i18n/es.json` | Editar · {module} | Título al editar un registro de módulo | aprobado USR 2026-12-09 |
| `panel.media.title` | `src/core/i18n/es.json` | Biblioteca de media | Título de `/admin/media` | aprobado USR 2026-12-09 |
| `panel.media.uploadTitle` | `src/core/i18n/es.json` | Subir archivo | Subtítulo del formulario de subida en `/admin/media` | aprobado USR 2026-12-09 |
| `panel.media.fileLabel` | `src/core/i18n/es.json` | Archivo | Campo de selección de archivo al subir o sustituir | aprobado USR 2026-12-11 |
| `panel.media.kindLabel` | `src/core/i18n/es.json` | Tipo | Selector imagen/documento en `/admin/media` | aprobado USR 2026-12-09 |
| `panel.media.kindImage` | `src/core/i18n/es.json` | Imagen | Opción imagen en `/admin/media` | aprobado USR 2026-12-09 |
| `panel.media.kindDocument` | `src/core/i18n/es.json` | Archivo descargable (PDF, JPG o PNG) | Tipo de archivo: PDF, o foto o logo para descargar tal cual (kit de prensa) | aprobado USR 2026-12-11 |
| `panel.media.altEsLabel` | `src/core/i18n/es.json` | Texto alternativo (es) | Campo alt en español al subir o editar imagen | aprobado USR 2026-12-09 |
| `panel.media.altEnLabel` | `src/core/i18n/es.json` | Texto alternativo (en) | Campo alt en inglés opcional al subir imagen | aprobado USR 2026-12-09 |
| `panel.media.creditLabel` | `src/core/i18n/es.json` | Crédito o autoría | Campo crédito en `/admin/media` | aprobado USR 2026-12-09 |
| `panel.media.bwFilterLabel` | `src/core/i18n/es.json` | Filtro B/N CSS | Campo `--bn` opcional para retratos | aprobado USR 2026-12-09 |
| `panel.media.versionLabel` | `src/core/i18n/es.json` | Versión del documento | Campo versión para PDFs en `/admin/media` | aprobado USR 2026-12-09 |
| `panel.media.uploadBtn` | `src/core/i18n/es.json` | Subir archivo | Botón de subida en `/admin/media` | aprobado USR 2026-12-09 |
| `panel.media.uploading` | `src/core/i18n/es.json` | Subiendo... | Estado del botón durante la subida | aprobado USR 2026-12-09 |
| `panel.media.resizedNotice` | `src/core/i18n/es.json` | Imagen reducida automáticamente antes de subirla | Aviso al reducir imagen grande en navegador | aprobado USR 2026-12-09 |
| `panel.media.pdfTooLarge` | `src/core/i18n/es.json` | El PDF supera ~4,5 MB y puede fallar al subirlo desde el navegador. | Aviso R-23 para PDFs que exceden el límite. Retirado el 2026-12-11: los archivos grandes se suben por trozos | aprobado USR 2026-12-09 |
| `panel.media.existingTitle` | `src/core/i18n/es.json` | Archivos guardados | Subtítulo del listado de `/admin/media` | aprobado USR 2026-12-09 |
| `panel.media.pathLabel` | `src/core/i18n/es.json` | Ruta en el repositorio | Columna ruta en `/admin/media` | aprobado USR 2026-12-09 |
| `panel.media.noStorage` | `src/core/i18n/es.json` | El almacenamiento del repositorio no está configurado en este entorno. | Error 503 cuando falta `GITHUB_TOKEN`/`GITHUB_BRANCH` | aprobado USR 2026-12-09 |
| `panel.modules.title` | `src/core/i18n/es.json` | Módulos del sitio | Título de `/admin/modulos` | aprobado USR 2026-12-09 |
| `panel.modules.moduleCol` | `src/core/i18n/es.json` | Módulo | Columna módulo en `/admin/modulos` | aprobado USR 2026-12-09 |
| `panel.modules.enabledCol` | `src/core/i18n/es.json` | Activo | Columna activar/desactivar en `/admin/modulos` | aprobado USR 2026-12-09 |
| `panel.modules.orderCol` | `src/core/i18n/es.json` | Orden | Columna orden en `/admin/modulos` | aprobado USR 2026-12-09 |
| `panel.users.title` | `src/core/i18n/es.json` | Cuentas y acceso | Título de `/admin/usuarios` | aprobado USR 2026-12-09 |
| `panel.users.inviteTitle` | `src/core/i18n/es.json` | Invitar a una persona | Subtítulo del formulario de invitación | aprobado USR 2026-12-09 |
| `panel.users.emailLabel` | `src/core/i18n/es.json` | Correo electrónico | Campo/columna correo en `/admin/usuarios` | aprobado USR 2026-12-09 |
| `panel.users.nameLabel` | `src/core/i18n/es.json` | Nombre | Campo/columna nombre en `/admin/usuarios` | aprobado USR 2026-12-09 |
| `panel.users.roleLabel` | `src/core/i18n/es.json` | Rol | Campo/columna rol en `/admin/usuarios` | aprobado USR 2026-12-09 |
| `panel.users.inviteBtn` | `src/core/i18n/es.json` | Crear invitación | Botón para generar enlace de invitación | aprobado USR 2026-12-09 |
| `panel.users.inviteLinkTitle` | `src/core/i18n/es.json` | Enlace de invitación (válido 48 h, un solo uso; entrégalo en mano) | Encabezado del enlace generado | aprobado USR 2026-12-09 |
| `panel.users.resetBtn` | `src/core/i18n/es.json` | Restablecer acceso | Botón para generar enlace de restablecimiento | aprobado USR 2026-12-09 |
| `panel.users.resetLinkTitle` | `src/core/i18n/es.json` | Enlace de restablecimiento (válido 30 min, un solo uso; entrégalo en mano) | Encabezado del enlace de reset generado | aprobado USR 2026-12-09 |
| `panel.users.listTitle` | `src/core/i18n/es.json` | Cuentas activas | Subtítulo de la tabla de usuarios | aprobado USR 2026-12-09 |
| `panel.users.verificationCol` | `src/core/i18n/es.json` | Verificación | Columna `provisional` / `verified` en `/admin/usuarios` | aprobado USR 2026-12-09 |
| `panel.audit.title` | `src/core/i18n/es.json` | Registro de auditoría | Título de `/admin/auditoria` | aprobado USR 2026-12-09 |
| `panel.audit.filterEntity` | `src/core/i18n/es.json` | Filtrar por entidad | Etiqueta de filtro en `/admin/auditoria` | aprobado USR 2026-12-09 |
| `panel.audit.filterBtn` | `src/core/i18n/es.json` | Filtrar | Botón del filtro de `/admin/auditoria` | aprobado USR 2026-12-09 |
| `panel.audit.whenCol` | `src/core/i18n/es.json` | Fecha | Columna fecha en `/admin/auditoria` | aprobado USR 2026-12-09 |
| `panel.audit.actionCol` | `src/core/i18n/es.json` | Acción | Columna acción en `/admin/auditoria` | aprobado USR 2026-12-09 |
| `panel.audit.entityCol` | `src/core/i18n/es.json` | Entidad | Columna entidad en `/admin/auditoria` | aprobado USR 2026-12-09 |
| `panel.audit.userCol` | `src/core/i18n/es.json` | Usuario | Columna usuario en `/admin/auditoria` | aprobado USR 2026-12-09 |
| `panel.account.title` | `src/core/i18n/es.json` | Mi cuenta | Título de `/admin/cuenta` | aprobado USR 2026-12-09 |
| `panel.account.sessionsTitle` | `src/core/i18n/es.json` | Sesiones abiertas | Subtítulo de sesiones activas en `/admin/cuenta` | aprobado USR 2026-12-09 |
| `panel.account.deviceCol` | `src/core/i18n/es.json` | Dispositivo | Columna navegador/SO en `/admin/cuenta` | aprobado USR 2026-12-09 |
| `panel.account.lastSeenCol` | `src/core/i18n/es.json` | Última actividad | Columna última actividad en `/admin/cuenta` | aprobado USR 2026-12-09 |
| `panel.account.currentLabel` | `src/core/i18n/es.json` | Sesión actual | Etiqueta junto a la sesión en curso | aprobado USR 2026-12-09 |
| `panel.account.revokeBtn` | `src/core/i18n/es.json` | Cerrar sesión | Botón para revocar una sesión concreta | aprobado USR 2026-12-09 |
| `panel.account.deleteTitle` | `src/core/i18n/es.json` | Borrar mi cuenta | Subtítulo de baja en `/admin/cuenta` | aprobado USR 2026-12-09 |
| `panel.account.deleteWarning` | `src/core/i18n/es.json` | Al confirmar con tu contraseña se cerrarán todas tus sesiones y se dará de baja tu cuenta. | Aviso antes de borrar la cuenta | aprobado USR 2026-12-09 |
| `panel.account.passwordLabel` | `src/core/i18n/es.json` | Contraseña actual | Campo de confirmación en `/admin/cuenta` | aprobado USR 2026-12-09 |
| `panel.account.deleteBtn` | `src/core/i18n/es.json` | Borrar mi cuenta | Botón para confirmar el borrado de cuenta | aprobado USR 2026-12-09 |
| `panel.field.slug` | `src/core/i18n/es.json` | Slug | Etiqueta del campo `slug` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.name` | `src/core/i18n/es.json` | Nombre | Etiqueta del campo `name` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.title` | `src/core/i18n/es.json` | Título | Etiqueta del campo `title` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.subtitle` | `src/core/i18n/es.json` | Subtítulo | Etiqueta del campo `subtitle` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.role` | `src/core/i18n/es.json` | Rol o instrumento | Etiqueta del campo `role` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.bio` | `src/core/i18n/es.json` | Biografía | Etiqueta del campo `bio` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.photo_id` | `src/core/i18n/es.json` | Foto | Selector de foto en los formularios (miembros, prensa) | aprobado USR 2026-12-11 |
| `panel.field.sort_order` | `src/core/i18n/es.json` | Orden | Etiqueta del campo `sort_order` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.status` | `src/core/i18n/es.json` | Estado de publicación | Etiqueta del campo `status` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.date` | `src/core/i18n/es.json` | Fecha (DD-MM-AAAA) | Etiqueta del campo `date` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.starts_at` | `src/core/i18n/es.json` | Hora de inicio | Etiqueta del campo `starts_at` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.doors_at` | `src/core/i18n/es.json` | Apertura de puertas | Etiqueta del campo `doors_at` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.ends_at` | `src/core/i18n/es.json` | Hora de fin | Etiqueta del campo `ends_at` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.description` | `src/core/i18n/es.json` | Descripción | Etiqueta del campo `description` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.organizer` | `src/core/i18n/es.json` | Organizador | Etiqueta del campo `organizer` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.event_status` | `src/core/i18n/es.json` | Estado del evento | Etiqueta del campo `event_status` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.poster_id` | `src/core/i18n/es.json` | Cartel | Selector del cartel en el formulario de conciertos | aprobado USR 2026-12-11 |
| `panel.field.tickets_url` | `src/core/i18n/es.json` | URL de entradas | Etiqueta del campo `tickets_url` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.price_online_cents` | `src/core/i18n/es.json` | Precio anticipada (céntimos) | Etiqueta del campo `price_online_cents` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.price_door_cents` | `src/core/i18n/es.json` | Precio taquilla (céntimos) | Etiqueta del campo `price_door_cents` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.lineup` | `src/core/i18n/es.json` | Bandas del cartel | Etiqueta del campo `lineup` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.setlist` | `src/core/i18n/es.json` | Repertorio | Etiqueta del campo `setlist` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.report_title` | `src/core/i18n/es.json` | Título de crónica | Etiqueta del campo `report_title` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.report` | `src/core/i18n/es.json` | Crónica | Etiqueta del campo `report` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.report_image_id` | `src/core/i18n/es.json` | Foto de la crónica | Selector de la foto de la crónica en el formulario de conciertos | aprobado USR 2026-12-11 |
| `panel.field.gallery_id` | `src/core/i18n/es.json` | ID de galería | Etiqueta del campo `gallery_id` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.outlet` | `src/core/i18n/es.json` | Medio | Etiqueta del campo `outlet` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.author` | `src/core/i18n/es.json` | Autoría | Etiqueta del campo `author` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.published_on` | `src/core/i18n/es.json` | Fecha de publicación (DD-MM-AAAA) | Etiqueta del campo `published_on` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.url` | `src/core/i18n/es.json` | Enlace al artículo | Etiqueta del campo `url` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.quote` | `src/core/i18n/es.json` | Cita destacada | Etiqueta del campo `quote` en formularios del panel | aprobado USR 2026-12-09 |
| `panel.field.concert_id` | `src/core/i18n/es.json` | ID de concierto | Etiqueta del campo `concert_id` en formularios del panel | aprobado USR 2026-12-09 |

## WP8 · Formularios, newsletter y correos

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `contact.form.title` | `src/modules/contact/i18n.json` | Escríbenos | Título del formulario público de contacto | aprobado USR 2026-12-09 |
| `contact.form.name` | `src/modules/contact/i18n.json` | Nombre | Campo nombre del formulario de contacto | aprobado USR 2026-12-09 |
| `contact.form.email` | `src/modules/contact/i18n.json` | Correo electrónico | Campo correo del formulario de contacto | aprobado USR 2026-12-09 |
| `contact.form.subject` | `src/modules/contact/i18n.json` | Asunto (opcional) | Campo asunto del formulario de contacto | aprobado USR 2026-12-09 |
| `contact.form.message` | `src/modules/contact/i18n.json` | Mensaje | Área de mensaje del formulario de contacto | aprobado USR 2026-12-09 |
| `contact.form.privacy_accepted` | `src/modules/contact/i18n.json` | Acepto la política de privacidad para que respondáis a este mensaje. | Casilla de consentimiento de contacto | aprobado USR 2026-12-09 |
| `contact.form.privacy_accepted.hint` | `src/modules/contact/i18n.json` | Tu mensaje se envía por correo a la banda y no se guarda en ninguna base de datos. | Aclaración bajo la casilla de contacto | aprobado USR 2026-12-09 |
| `contact.form.submit` | `src/modules/contact/i18n.json` | Enviar mensaje | Botón enviar de contacto | aprobado USR 2026-12-09 |
| `contact.form.sending` | `src/modules/contact/i18n.json` | Enviando... | Estado de envío de contacto | aprobado USR 2026-12-09 |
| `contact.form.sentOk` | `src/modules/contact/i18n.json` | Mensaje enviado. Te responderemos lo antes posible. | Confirmación al enviar contacto | aprobado USR 2026-12-09 |
| `contact.form.errorInvalid` | `src/modules/contact/i18n.json` | Revisa los campos marcados antes de enviar. | Error 400 de validación en contacto | aprobado USR 2026-12-09 |
| `contact.form.errorCaptcha` | `src/modules/contact/i18n.json` | No pudimos validar la comprobación antispam. Inténtalo de nuevo. | Error de ALTCHA en contacto | aprobado USR 2026-12-09 |
| `contact.form.errorGeneric` | `src/modules/contact/i18n.json` | No se ha podido enviar el mensaje ahora mismo. | Error 5xx/red en contacto | aprobado USR 2026-12-09 |
| `contact.form.fallback` | `src/modules/contact/i18n.json` | También puedes pulsar "Ver correo" más arriba o escribirnos desde Linktree. | Alternativa accesible ante fallo en contacto | aprobado USR 2026-12-09 |
| `contact.form.honeypot` | `src/modules/contact/i18n.json` | No rellenar este campo | Etiqueta del campo trampa oculto en contacto | aprobado USR 2026-12-09 |
| `booking.form.title` | `src/modules/booking/i18n.json` | Contratación | Título del formulario de contratación | aprobado USR 2026-12-09 |
| `booking.form.name` | `src/modules/booking/i18n.json` | Persona de contacto | Campo contacto en contratación | aprobado USR 2026-12-09 |
| `booking.form.email` | `src/modules/booking/i18n.json` | Correo electrónico | Campo correo en contratación | aprobado USR 2026-12-09 |
| `booking.form.organization` | `src/modules/booking/i18n.json` | Sala, festival o promotora (opcional) | Campo entidad en contratación | aprobado USR 2026-12-09 |
| `booking.form.event_date` | `src/modules/booking/i18n.json` | Fecha prevista (DD-MM-AAAA) | Campo fecha en contratación | aprobado USR 2026-12-09 |
| `booking.form.venue_or_city` | `src/modules/booking/i18n.json` | Sala y ciudad | Campo ubicación en contratación | aprobado USR 2026-12-09 |
| `booking.form.details` | `src/modules/booking/i18n.json` | Detalles de la fecha o propuesta | Área de detalles en contratación | aprobado USR 2026-12-09 |
| `booking.form.privacy_accepted` | `src/modules/booking/i18n.json` | Acepto la política de privacidad para tramitar esta solicitud de contratación. | Casilla de consentimiento en contratación | aprobado USR 2026-12-09 |
| `booking.form.privacy_accepted.hint` | `src/modules/booking/i18n.json` | Tu solicitud llega directamente al correo de la banda y no se almacena en ninguna base de datos. | Aclaración bajo la casilla de contratación | aprobado USR 2026-12-09 |
| `booking.form.submit` | `src/modules/booking/i18n.json` | Enviar solicitud | Botón enviar de contratación | aprobado USR 2026-12-09 |
| `booking.form.sending` | `src/modules/booking/i18n.json` | Enviando... | Estado de envío de contratación | aprobado USR 2026-12-09 |
| `booking.form.sentOk` | `src/modules/booking/i18n.json` | Solicitud enviada. Revisa tu correo para el acuse de recibo. | Confirmación al enviar contratación | aprobado USR 2026-12-09 |
| `booking.form.errorInvalid` | `src/modules/booking/i18n.json` | Revisa los campos marcados (usa formato DD-MM-AAAA para la fecha). | Error 400 de validación en contratación | aprobado USR 2026-12-09 |
| `booking.form.errorCaptcha` | `src/modules/booking/i18n.json` | No pudimos validar la comprobación antispam. Inténtalo de nuevo. | Error de ALTCHA en contratación | aprobado USR 2026-12-09 |
| `booking.form.errorGeneric` | `src/modules/booking/i18n.json` | No se ha podido enviar la solicitud ahora mismo. | Error 5xx/red en contratación | aprobado USR 2026-12-09 |
| `booking.form.fallback` | `src/modules/booking/i18n.json` | Si el fallo persiste, escribe mediante "Ver correo" o Linktree. | Alternativa accesible ante fallo en contratación | aprobado USR 2026-12-09 |
| `booking.form.honeypot` | `src/modules/booking/i18n.json` | No rellenar este campo | Etiqueta del campo trampa oculto en contratación | aprobado USR 2026-12-09 |
| `booking.mail.ackSubject` | `src/modules/booking/i18n.json` | A-49 · Hemos recibido tu solicitud de contratación | Asunto del acuse de recibo de contratación | aprobado USR 2026-12-09 |
| `booking.mail.ackBody` | `src/modules/booking/i18n.json` | Hola {name}, Hemos recibido tu solicitud de contratación para el {date} ({venue}). Te responderemos lo antes posible. Un saludo, A-49 | Cuerpo del acuse de recibo de contratación | aprobado USR 2026-12-09 |
| `newsletter.form.title` | `src/modules/newsletter/i18n.json` | Newsletter | Título del bloque de suscripción | aprobado USR 2026-12-09 |
| `newsletter.form.intro` | `src/modules/newsletter/i18n.json` | Recibe solo avisos de conciertos y novedades de la banda. | Introducción del formulario de newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.email` | `src/modules/newsletter/i18n.json` | Correo electrónico | Campo correo en newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.privacy_accepted` | `src/modules/newsletter/i18n.json` | Acepto recibir correos de la banda conforme a la política de privacidad (consentimiento {version}). | Casilla de consentimiento versionado en newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.privacy_accepted.hint` | `src/modules/newsletter/i18n.json` | Doble opt-in: te enviaremos un enlace de confirmación válido 7 días. Puedes darte de baja en un clic. | Ayuda de doble opt-in y baja | aprobado USR 2026-12-09 |
| `newsletter.form.submit` | `src/modules/newsletter/i18n.json` | Suscribirme | Botón de alta en newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.sending` | `src/modules/newsletter/i18n.json` | Enviando... | Estado durante el alta en newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.sentOk` | `src/modules/newsletter/i18n.json` | Si el correo es válido, recibirás un enlace para confirmar tu suscripción. | Respuesta uniforme ante alta o duplicado en newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.errorInvalid` | `src/modules/newsletter/i18n.json` | Introduce un correo válido y acepta el consentimiento. | Error 400 en newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.errorCaptcha` | `src/modules/newsletter/i18n.json` | No pudimos validar la comprobación antispam. Inténtalo de nuevo. | Error de ALTCHA en newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.errorGeneric` | `src/modules/newsletter/i18n.json` | No se pudo completar la suscripción en este momento. | Error 5xx en newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.fallback` | `src/modules/newsletter/i18n.json` | También puedes seguir los próximos conciertos en Linktree. | Alternativa ante fallo en newsletter | aprobado USR 2026-12-09 |
| `newsletter.form.honeypot` | `src/modules/newsletter/i18n.json` | No rellenar este campo | Etiqueta del campo trampa oculto en newsletter | aprobado USR 2026-12-09 |
| `newsletter.confirm.title` | `src/modules/newsletter/i18n.json` | Confirmar suscripción | Título de `/newsletter/confirmar` | aprobado USR 2026-12-09 |
| `newsletter.confirm.intro` | `src/modules/newsletter/i18n.json` | Pulsa el botón inferior para confirmar tu suscripción a la newsletter de A-49. | Instrucción en `/newsletter/confirmar` (R-16) | aprobado USR 2026-12-09 |
| `newsletter.confirm.submit` | `src/modules/newsletter/i18n.json` | Confirmar suscripción | Botón POST en `/newsletter/confirmar` | aprobado USR 2026-12-09 |
| `newsletter.confirm.done` | `src/modules/newsletter/i18n.json` | Suscripción confirmada. Gracias por acompañarnos. | Estado tras confirmar por POST | aprobado USR 2026-12-09 |
| `newsletter.confirm.invalid` | `src/modules/newsletter/i18n.json` | Este enlace de confirmación no es válido o ha caducado. | Error con token inválido o caducado | aprobado USR 2026-12-09 |
| `newsletter.confirm.missing` | `src/modules/newsletter/i18n.json` | Falta el token de confirmación en el enlace. | Error si falta token en URL | aprobado USR 2026-12-09 |
| `newsletter.unsubscribe.title` | `src/modules/newsletter/i18n.json` | Darse de baja | Título de `/newsletter/baja` | aprobado USR 2026-12-09 |
| `newsletter.unsubscribe.intro` | `src/modules/newsletter/i18n.json` | Pulsa el botón para dejar de recibir correos de la newsletter de A-49. | Instrucción en `/newsletter/baja` (R-16) | aprobado USR 2026-12-09 |
| `newsletter.unsubscribe.submit` | `src/modules/newsletter/i18n.json` | Confirmar baja | Botón POST en `/newsletter/baja` | aprobado USR 2026-12-09 |
| `newsletter.unsubscribe.done` | `src/modules/newsletter/i18n.json` | Baja completada. Tu dirección ya no recibirá más avisos. | Estado tras baja confirmada | aprobado USR 2026-12-09 |
| `newsletter.unsubscribe.missing` | `src/modules/newsletter/i18n.json` | Falta el token de baja en el enlace. | Error si falta token de baja en URL | aprobado USR 2026-12-09 |
| `newsletter.mail.confirmSubject` | `src/modules/newsletter/i18n.json` | A-49 · Confirma tu suscripción a la newsletter | Asunto del correo de doble opt-in | aprobado USR 2026-12-09 |
| `newsletter.mail.confirmBody` | `src/modules/newsletter/i18n.json` | Hola, Para confirmar tu suscripción (versión de consentimiento {version}), abre este enlace en los próximos 7 días: {url} Si no solicitaste esta suscripción, ignora este correo. | Cuerpo del correo de confirmación de alta | aprobado USR 2026-12-09 |
| `newsletter.mail.unsubscribeFooter` | `src/modules/newsletter/i18n.json` | Si quieres darte de baja en cualquier momento: {url} | Pie de enlace de baja en avisos | aprobado USR 2026-12-09 |
| `newsletter.mail.newsSubject` | `src/modules/newsletter/i18n.json` | A-49 · Nueva noticia: {title} | Asunto del aviso automático de noticia | aprobado USR 2026-12-09 |
| `newsletter.mail.newsBody` | `src/modules/newsletter/i18n.json` | {title} {summary} Leer completa: {url} | Cuerpo del aviso automático de noticia | aprobado USR 2026-12-09 |

## WP9 · EPK, galerías y noticias

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `members.home.more` | `src/modules/members/i18n.json` | Conoce a la banda | Botón del bloque de portada de la banda hacia `/banda` | aprobado USR 2026-12-09 |
| `concerts.home.next` | `src/modules/concerts/i18n.json` | Próximo concierto | Rótulo del bloque de portada cuando hay un concierto anunciado | aprobado USR 2026-12-09 |
| `concerts.home.last` | `src/modules/concerts/i18n.json` | Último concierto | Rótulo del bloque de portada cuando no hay ninguno anunciado (hoy: Fun Club) | aprobado USR 2026-12-09 |
| `concerts.home.all` | `src/modules/concerts/i18n.json` | Ver todos los conciertos | Botón del bloque de portada del concierto hacia `/conciertos` | aprobado USR 2026-12-09 |
| `concerts.detail.gallery` | `src/modules/concerts/i18n.json` | Ver la galería | Botón de la ficha de concierto hacia su galería (solo si está publicada) | aprobado USR 2026-12-09 |
| `ui.nav.news` | `src/ui/i18n.json` | Noticias | Entrada del menú y del pie, título de `/noticias`, migas de pan y título del RSS (`A-49 · Noticias`) | aprobado USR 2026-12-09 |
| `news.home.latest` | `src/modules/news/i18n.json` | Última noticia | Rótulo del bloque de portada de la noticia más reciente | aprobado USR 2026-12-09 |
| `news.home.all` | `src/modules/news/i18n.json` | Todas las noticias | Botón del bloque de portada hacia `/noticias` | aprobado USR 2026-12-09 |
| `news.read` | `src/modules/news/i18n.json` | Leer la noticia | Botón del bloque de portada hacia la noticia | aprobado USR 2026-12-09 |
| `news.rss` | `src/modules/news/i18n.json` | Suscribirse por RSS | Botón de `/noticias` hacia `/noticias/rss.xml` | aprobado USR 2026-12-09 |
| `ui.nav.gallery` | `src/ui/i18n.json` | Galería | Entrada del menú y del pie, título de `/galeria` y migas de pan | aprobado USR 2026-12-09 |
| `gallery.photos` | `src/modules/gallery/i18n.json` | {count} fotos | Número de fotos de cada galería en `/galeria` | aprobado USR 2026-12-09 |
| `gallery.credit` | `src/modules/gallery/i18n.json` | Foto: {credit} | Crédito bajo cada foto de una galería (solo si consta el autor, `docs/fuentes.md` §8 duda 16) | aprobado USR 2026-12-09 |
| `gallery.photo` | `src/modules/gallery/i18n.json` | Foto | Nombre accesible del visor al abrir una foto de galería (el de los carteles es "Cartel") | aprobado USR 2026-12-09 |
| `ui.lightbox.prev` | `src/ui/i18n.json` | Foto anterior | Botón del visor para ir a la foto anterior de la galería (también flecha izquierda) | aprobado USR 2026-12-09 |
| `ui.lightbox.next` | `src/ui/i18n.json` | Foto siguiente | Botón del visor para ir a la foto siguiente de la galería (también flecha derecha) | aprobado USR 2026-12-09 |
| `ui.nav.epk` | `src/ui/i18n.json` | EPK | Entrada del menú y del pie, título de `/epk` y migas de pan | aprobado USR 2026-12-09 |
| `epk.title` | `src/modules/epk/i18n.json` | Electronic Press Kit | Título de `/epk` (h1, `<title>` y miga de pan); el menú y el pie siguen diciendo "EPK". Texto dado por el usuario | aprobado USR 2026-12-09 |
| `epk.kit.title` | `src/modules/epk/i18n.json` | Kit de prensa | Título del bloque de fotos, logo y dossier de `/epk` | aprobado USR 2026-12-09 |
| `epk.kit.zip` | `src/modules/epk/i18n.json` | Descargar todo (ZIP) | Botón del ZIP del kit de prensa (solo con más de un archivo) | aprobado USR 2026-12-09 |
| `epk.docs.title` | `src/modules/epk/i18n.json` | Rider técnico | Título del bloque de rider, stage plot y hospitality de `/epk` (el usuario cambió "Documentación técnica" por este) | aprobado USR 2026-12-09 |
| `epk.download` | `src/modules/epk/i18n.json` | Descargar | Botón de descarga de cada archivo del EPK | aprobado USR 2026-12-09 |
| `epk.version` | `src/modules/epk/i18n.json` | Versión {version} | Versión de un documento del EPK, junto a su fecha, formato y tamaño (`Versión 7 · 06-12-2026 · PDF · 117 KB`) | aprobado USR 2026-12-09 |

## WP11 · Legal

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP13 · Reparto en páginas

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `ui.nav.press` | `src/ui/i18n.json` | Prensa | Entrada del menú y del pie, título de la página `/prensa` y botón de la crónica "El primer paso" (al final de `/banda` desde 2026-12-09) hacia `/prensa` | aprobado USR 2026-12-09 |
| `concerts.detail.doors` | `src/modules/concerts/i18n.json` | Apertura de puertas: {time} | Hora de puertas en la ficha de concierto (`{time}` = `19:30`) | aprobado USR 2026-12-09 |
| `concerts.detail.lineup` | `src/modules/concerts/i18n.json` | En el cartel | Rótulo de la lista de bandas en la ficha de concierto | aprobado USR 2026-12-09 |
| `concerts.ics.event` | `src/modules/concerts/i18n.json` | Añadir al calendario | Rótulo del grupo de la ficha para añadir el concierto (Google Calendar u otra aplicación); hasta 2026-12-09 era el botón del `.ics` | aprobado USR 2026-12-09 |
| `concerts.ics.feed` | `src/modules/concerts/i18n.json` | Suscribirse al calendario de conciertos | Rótulo del grupo de `/conciertos` y de la ficha para suscribirse al feed (Google Calendar u otra aplicación); hasta 2026-12-09 era el botón del feed | aprobado USR 2026-12-09 |

## Ajustes tras los flujos del usuario (2026-12-09)

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `concerts.calendar.google` | `src/modules/concerts/i18n.json` | Google Calendar | Botón para añadir el concierto o suscribirse al feed en Google Calendar (ficha y `/conciertos`) | aprobado USR 2026-12-09 |
| `concerts.calendar.other` | `src/modules/concerts/i18n.json` | Apple, Outlook y otros | Botón con el `.ics` del concierto o la suscripción `webcal://` al feed, para el resto de aplicaciones de calendario | aprobado USR 2026-12-09 |

## Descripciones de página para Google (2026-12-10)

Hoy todas las páginas usan la descripción de la web (`site.description`, la de la portada). Estas son las propuestas para cada página. Solo usan datos con fuente (DOS págs. 3, 7 y 9, WEB:7, §5 y §6.1 de `docs/fuentes.md`) y no escriben el correo. Aprobadas el 2026-12-10: cada página usa la suya (`pageDescription`) en lugar de `site.description`. Rondan los 130-155 caracteres, lo que Google muestra sin cortar.

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `members.seo.description` | `src/modules/members/i18n.json` | Los seis músicos de A-49: Javi y Carlos (guitarras), Jesús (bajo), Guille (batería), Nico (teclado) y Marina (voz). Rock alternativo, flamenco y funk. | `<meta name="description">` y `og:description` de `/banda`. Reparto y orden de DOS pág. 7; "teclado" depende de la duda 11 de fuentes | aprobado USR 2026-12-26 |
| `concerts.seo.description` | `src/modules/concerts/i18n.json` | Conciertos de A-49, banda de rock alternativo, flamenco y funk de Sevilla: próximas fechas con entradas y calendario, y conciertos anteriores con su cartel. | Descripción de `/conciertos`. No nombra salas ni fechas, para que no se quede vieja | aprobado USR 2026-12-26 |
| `press.seo.description` | `src/modules/press/i18n.json` | Lo que se ha escrito sobre A-49, banda de rock alternativo, flamenco y funk de Sevilla: reseñas y menciones en prensa, con enlace a cada artículo. | Descripción de `/prensa` | aprobado USR 2026-12-26 |
| `epk.seo.description` | `src/modules/epk/i18n.json` | Electronic Press Kit de A-49 para salas, promotores y prensa: dossier de la banda y rider técnico en PDF, listos para descargar. | Descripción de `/epk`. Si se añaden fotos o logo al kit, hay que ampliarla | aprobado USR 2026-12-10 |
| `contact.seo.description` | `src/modules/contact/i18n.json` | Contacto y contratación de A-49, banda de Sevilla: para organizar una actuación o hablar con la banda, por correo o en Instagram (@what.the.a49). | Descripción de `/contacto`. Sigue el texto de DOS pág. 9, sin escribir el correo | aprobado USR 2026-12-10 |

## Datos del usuario (2026-12-10)

Textos para mostrar los datos que dio el usuario el 2026-12-10: precios de los carteles, crédito del cartel e Instagram de los miembros en el panel. Las palabras "online" y "taquilla" son las de los carteles (`docs/fuentes.md` §4).

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `concerts.detail.prices` | `src/modules/concerts/i18n.json` | Entradas: {prices} | Línea de precios de la ficha del concierto; `{prices}` son los de abajo separados por " · " (`Entradas: 7 € online · 10 € en taquilla`) | aprobado USR 2026-12-10 |
| `concerts.detail.price.online` | `src/modules/concerts/i18n.json` | {price} online | Precio de la entrada anticipada | aprobado USR 2026-12-10 |
| `concerts.detail.price.door` | `src/modules/concerts/i18n.json` | {price} en taquilla | Precio en taquilla | aprobado USR 2026-12-10 |
| `concerts.detail.poster_credit` | `src/modules/concerts/i18n.json` | Cartel: {credit} | Crédito bajo el cartel de la ficha (`Cartel: @33spacioblanco`) | aprobado USR 2026-12-10 |
| `panel.field.instagram` | `src/core/i18n/es.json` | Instagram (usuario, sin @) | Etiqueta del campo del panel para el Instagram de cada miembro | aprobado USR 2026-12-10 |

## Bio corta y subtítulo (2026-12-10)

Propuestas a petición del usuario. El 2026-12-10 quedaron aprobadas las recomendadas, la opción A de bio corta y la opción 1 de subtítulo ("lo anterior queda aprobado"). Solo usan datos con fuente: DOS págs. 3, 4, 5 y 8, y §4.2 de `docs/fuentes.md`. La bio corta iría en la sección `bio-corta` del EPK, con su botón de copiar. El subtítulo sustituiría a "Banda de rock de Sevilla" en el título, en `og:title`, en el h1 accesible y en el alt de la imagen OG; debe conservar "Sevilla" para no confundirse con la autovía ni con la otra A-49.

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `bio-corta` (opción A) | `src/core/content/seeds/sections.json` | A-49 es una banda de Sevilla formada por seis músicos que mezcla rock alternativo, funk y punk con matices de rock progresivo, metal y jazz fusion. Dio su primer concierto el 1 de mayo de 2026 en Malandar Music Club. | Bio corta del EPK, informativa, para salas y prensa. Retirada de la web el 2026-12-10 a petición del usuario | aprobado USR 2026-12-10 |
| `bio-corta` (opción B) | `src/core/content/seeds/sections.json` | Seis músicos de Sevilla, seis formas de entender la música. A-49 nació entre ensayos y amistad, y mezcla rock alternativo, funk y punk en un sonido que sigue en construcción. | Bio corta del EPK, más de la banda | rechazado |
| `site.tagline` (opción 1) | `src/core/config/site.ts` | Rock alternativo, flamenco y funk desde Sevilla | Subtítulo: `A-49 · Rock alternativo, flamenco y funk desde Sevilla` | aprobado USR 2026-12-26 |
| `site.tagline` (opción 2) | `src/core/config/site.ts` | Seis formas de entender la música | Subtítulo: `A-49 · Seis formas de entender la música`, el título del dossier; el más original, pero sin "Sevilla" ni "banda" | rechazado |
| `site.tagline` (opción 3) | `src/core/config/site.ts` | Seis músicos de Sevilla, un sonido en construcción | Subtítulo: `A-49 · Seis músicos de Sevilla, un sonido en construcción` | rechazado |

## Archivos e imágenes desde el panel (2026-12-11)

Selector de archivos en los formularios, fotos de las galerías, sustituir archivos, dónde se usa cada uno y textos de las páginas.

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `panel.field.cover_id` | `src/core/i18n/es.json` | Foto de portada | Selector de la foto de portada (galerías, noticias) | aprobado USR 2026-12-11 |
| `panel.field.media_id` | `src/core/i18n/es.json` | Archivo | Selector del archivo (documentos del EPK, fotos de galería) | aprobado USR 2026-12-11 |
| `panel.field.image_id` | `src/core/i18n/es.json` | Foto | Selector de la foto de un bloque de texto | aprobado USR 2026-12-11 |
| `panel.field.site_logo` | `src/core/i18n/es.json` | Logo de la web | "Se usa en" del logo en la biblioteca | aprobado USR 2026-12-11 |
| `panel.field.site_share_image` | `src/core/i18n/es.json` | Imagen al compartir la web | "Se usa en" de la imagen para compartir en la biblioteca | aprobado USR 2026-12-11 |
| `panel.media.fileTooLarge` | `src/core/i18n/es.json` | El archivo es demasiado grande: como mucho, 40 MB. | Error si el archivo pasa de 40 MB | aprobado USR 2026-12-11 |
| `panel.media.choose` | `src/core/i18n/es.json` | Elegir | Botón de un campo de archivo vacío | aprobado USR 2026-12-11 |
| `panel.media.change` | `src/core/i18n/es.json` | Cambiar | Botón de un campo de archivo con uno elegido | aprobado USR 2026-12-11 |
| `panel.media.remove` | `src/core/i18n/es.json` | Quitar | Botón para dejar un campo de archivo vacío | aprobado USR 2026-12-11 |
| `panel.media.none` | `src/core/i18n/es.json` | Sin archivo | Texto de un campo de archivo vacío | aprobado USR 2026-12-11 |
| `panel.media.libraryTab` | `src/core/i18n/es.json` | Elegir de la biblioteca | Pestaña y título del selector: elegir uno existente | aprobado USR 2026-12-11 |
| `panel.media.uploadTab` | `src/core/i18n/es.json` | Subir uno nuevo | Pestaña y título del selector: subir uno | aprobado USR 2026-12-11 |
| `panel.media.select` | `src/core/i18n/es.json` | Usar | Etiqueta accesible de cada miniatura del selector («Usar: …») | aprobado USR 2026-12-11 |
| `panel.media.close` | `src/core/i18n/es.json` | Cerrar | Botón para cerrar el selector | aprobado USR 2026-12-11 |
| `panel.media.replace` | `src/core/i18n/es.json` | Sustituir archivo | Botón para sustituir un archivo en la biblioteca | aprobado USR 2026-12-11 |
| `panel.media.replaceHint` | `src/core/i18n/es.json` | El archivo nuevo ocupa el lugar del anterior en todos los sitios donde se usa. | Aviso del formulario de sustitución | aprobado USR 2026-12-11 |
| `panel.media.usedIn` | `src/core/i18n/es.json` | Se usa en | Etiqueta de dónde se usa cada archivo | aprobado USR 2026-12-11 |
| `panel.media.unused` | `src/core/i18n/es.json` | Sin usar | Archivo que no se usa en ningún sitio | aprobado USR 2026-12-11 |
| `panel.media.inUse` | `src/core/i18n/es.json` | No se puede borrar porque se usa en la web. Quítalo de esos sitios o sustitúyelo. | Error al intentar borrar un archivo en uso | aprobado USR 2026-12-11 |
| `panel.media.open` | `src/core/i18n/es.json` | Ver el archivo | Título del enlace de la miniatura | aprobado USR 2026-12-11 |
| `panel.media.all` | `src/core/i18n/es.json` | Todos | Filtro de la biblioteca: todos los tipos | aprobado USR 2026-12-11 |
| `panel.gallery.photosTitle` | `src/core/i18n/es.json` | Fotos de la galería | Título de la lista de fotos en la ficha de una galería | aprobado USR 2026-12-11 |
| `panel.gallery.addPhoto` | `src/core/i18n/es.json` | Añadir foto | Botón para añadir una foto a la galería | aprobado USR 2026-12-11 |
| `panel.gallery.caption` | `src/core/i18n/es.json` | Pie de foto | Campo del pie de cada foto | aprobado USR 2026-12-11 |
| `panel.gallery.moveUp` | `src/core/i18n/es.json` | Mover antes | Botón para subir una foto en el orden | aprobado USR 2026-12-11 |
| `panel.gallery.moveDown` | `src/core/i18n/es.json` | Mover después | Botón para bajar una foto en el orden | aprobado USR 2026-12-11 |
| `panel.gallery.removePhoto` | `src/core/i18n/es.json` | Quitar de la galería | Botón para quitar una foto de la galería | aprobado USR 2026-12-11 |
| `panel.gallery.saveFirst` | `src/core/i18n/es.json` | Guarda la galería para poder añadirle fotos. | Aviso en una galería nueva, antes de guardarla | aprobado USR 2026-12-11 |
| `panel.nav.sections` | `src/core/i18n/es.json` | Textos de las páginas | Entrada del menú del panel | aprobado USR 2026-12-11 |
| `panel.sections.title` | `src/core/i18n/es.json` | Textos de las páginas | Título de `/admin/bloques` | aprobado USR 2026-12-11 |
| `panel.sections.intro` | `src/core/i18n/es.json` | Los bloques de texto de la portada y de las demás páginas. Cada uno tiene su título, sus párrafos y, si la lleva, su foto. | Introducción de `/admin/bloques` | aprobado USR 2026-12-11 |
| `panel.sections.editTitle` | `src/core/i18n/es.json` | Editar «{section}» | Título al editar un bloque | aprobado USR 2026-12-11 |
| `panel.sections.titleEs` | `src/core/i18n/es.json` | Título | Campo del título del bloque (y columna del listado) | aprobado USR 2026-12-11 |
| `panel.sections.titleEn` | `src/core/i18n/es.json` | Título en inglés | Campo del título en inglés | aprobado USR 2026-12-11 |
| `panel.sections.titleHint` | `src/core/i18n/es.json` | Un salto de línea en el título se ve igual en la web. | Ayuda bajo el título | aprobado USR 2026-12-11 |
| `panel.sections.paragraphsTitle` | `src/core/i18n/es.json` | Párrafos | Grupo de párrafos (y columna del listado) | aprobado USR 2026-12-11 |
| `panel.sections.paragraphEs` | `src/core/i18n/es.json` | Párrafo | Campo de cada párrafo («Párrafo 1»…) | aprobado USR 2026-12-11 |
| `panel.sections.paragraphEn` | `src/core/i18n/es.json` | Párrafo en inglés | Campo de cada párrafo en inglés | aprobado USR 2026-12-11 |
| `panel.sections.lead` | `src/core/i18n/es.json` | Texto destacado | Casilla de párrafo destacado | aprobado USR 2026-12-11 |
| `panel.sections.fixedParagraph` | `src/core/i18n/es.json` | La página usa este párrafo en un sitio concreto: se puede cambiar, pero no quitar. | Aviso en los párrafos que la página usa en un sitio concreto | aprobado USR 2026-12-11 |
| `panel.sections.addParagraph` | `src/core/i18n/es.json` | Añadir párrafo | Botón para añadir un párrafo | aprobado USR 2026-12-11 |
| `panel.sections.removeParagraph` | `src/core/i18n/es.json` | Quitar párrafo | Botón para quitar un párrafo | aprobado USR 2026-12-11 |
| `panel.sections.moveUp` | `src/core/i18n/es.json` | Mover antes | Botón para subir un párrafo | aprobado USR 2026-12-11 |
| `panel.sections.moveDown` | `src/core/i18n/es.json` | Mover después | Botón para bajar un párrafo | aprobado USR 2026-12-11 |
| `panel.sections.image` | `src/core/i18n/es.json` | Foto | Selector de la foto del bloque | aprobado USR 2026-12-11 |

## Pulido SEO y auditoría web (2026-12-15)

Textos añadidos para aclarar en las fichas de conciertos pasados que ya se celebraron y ajustar la descripción de `/conciertos` cuando no hay próximas fechas anunciadas.

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `concerts.detail.past` | `src/modules/concerts/i18n.json` | Concierto ya celebrado | Rótulo sobre el título en la ficha de un concierto pasado | aprobado USR 2026-12-15 |
| `concerts.seo.description.past` | `src/modules/concerts/i18n.json` | Conciertos de A-49, banda de rock alternativo, flamenco y funk de Sevilla: historial de conciertos celebrados con su cartel y calendario para próximas fechas. | Descripción de `/conciertos` cuando no hay próximas fechas anunciadas | aprobado USR 2026-12-26 |

## Reproductor de YouTube con carga bajo demanda (2026-12-15)

Textos de accesibilidad y privacidad del reproductor de YouTube embebido bajo demanda (`youtube-nocookie.com`).

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `ui.youtube.play` | `src/ui/i18n.json` | Reproducir vídeo | Etiqueta y botón de reproducción del vídeo bajo demanda | aprobado USR 2026-12-15 |
| `ui.youtube.notice` | `src/ui/i18n.json` | Al reproducir se carga el reproductor externo de YouTube. | Aviso breve antes de cargar el reproductor externo de YouTube (retirado a petición del usuario) | rechazado |

## Modo blanco (2026-12-15)

Etiquetas accesibles del selector de modo blanco / modo oscuro.

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `ui.theme.toLight` | `src/ui/i18n.json` | Cambiar a modo blanco | Etiqueta accesible del botón cuando la web está en modo oscuro | aprobado USR 2026-12-15 |
| `ui.theme.toDark` | `src/ui/i18n.json` | Cambiar a modo oscuro | Etiqueta accesible del botón cuando la web está en modo blanco | aprobado USR 2026-12-15 |

## Arreglos de la auditoría del panel (2026-12-22)

Aviso en la web de los conciertos que cambian, apartado Salas del panel y error al guardar un texto que la web no puede publicar. `panel.field.venue_id` decía «ID de sala»: ahora la sala se elige de una lista.

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `concerts.status.cancelled` | `src/modules/concerts/i18n.json` | Cancelado | Aviso junto a la fecha de un concierto cancelado (portada, `/conciertos` y ficha) | aprobado USR 2026-12-22 |
| `concerts.status.postponed` | `src/modules/concerts/i18n.json` | Pospuesto | Aviso junto a la fecha de un concierto pospuesto | aprobado USR 2026-12-22 |
| `concerts.status.rescheduled` | `src/modules/concerts/i18n.json` | Reprogramado | Aviso junto a la fecha de un concierto con fecha nueva | aprobado USR 2026-12-22 |
| `concerts.status.moved_online` | `src/modules/concerts/i18n.json` | En línea | Aviso junto a la fecha de un concierto que pasa a ser en línea | aprobado USR 2026-12-22 |
| `panel.error.unpublishable` | `src/core/i18n/es.json` | Hay un texto que no se puede publicar: quita el correo electrónico, «a49rockband» o «A-49 Sevilla». | Error al guardar en el panel un texto que haría fallar la publicación de la web | aprobado USR 2026-12-22 |
| `panel.field.venue_id` | `src/core/i18n/es.json` | Sala | Lista de salas en el formulario de conciertos | aprobado USR 2026-12-22 |
| `panel.field.city` | `src/core/i18n/es.json` | Ciudad | Campo `city` del formulario de salas | aprobado USR 2026-12-22 |
| `panel.field.address` | `src/core/i18n/es.json` | Dirección | Campo `address` del formulario de salas | aprobado USR 2026-12-22 |
| `panel.field.map_url` | `src/core/i18n/es.json` | Enlace al mapa | Campo `map_url` del formulario de salas | aprobado USR 2026-12-22 |
| `panel.field.country` | `src/core/i18n/es.json` | País (dos letras, p. ej. ES) | Campo `country` del formulario de salas | aprobado USR 2026-12-22 |

## Títulos de página para Google (2026-12-22)

Auditoría SEO: los títulos decían poco («Conciertos · A-49»). Solo usan datos que ya están en la web. `/epk` y `/contacto` siguen con el de siempre («Electronic Press Kit · A-49»), igual que la portada.

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
| `members.seo.title` | `src/modules/members/i18n.json` | A-49: rock alternativo, flamenco y funk de Sevilla | `<title>` y `og:title` de `/banda` | aprobado USR 2026-12-26 |
| `concerts.seo.title` | `src/modules/concerts/i18n.json` | Conciertos de A-49: fechas, salas y carteles | `<title>` y `og:title` de `/conciertos` | aprobado USR 2026-12-22 |
| `concerts.seo.title.detail` | `src/modules/concerts/i18n.json` | {bands} en {venue}, {city} · {date} | `<title>` y `og:title` de la ficha de un concierto, con todas las bandas del cartel | aprobado USR 2026-12-22 |
| `press.seo.title` | `src/modules/press/i18n.json` | Prensa y entrevistas de A-49 | `<title>` y `og:title` de `/prensa` | aprobado USR 2026-12-22 |
