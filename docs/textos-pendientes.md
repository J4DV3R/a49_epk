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

## WP8 · Formularios, newsletter y correos

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP9 · EPK, galerías y noticias

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP11 · Legal

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|

## WP13 · Reparto en páginas

| Clave i18n | Archivo | Texto propuesto (ES) | Uso | Estado |
|---|---|---|---|---|
