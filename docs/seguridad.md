# Seguridad: ataques simulados y revisión semanal

Desde el 16-12-2026. Dos piezas que se complementan.

## 1. Ataques simulados (en cada subida)

`src/core/security/ataques.test.ts`. Corren con `npm test`, así que la CI normal los repite en cada
rama: un cambio que abra una vía de ataque no llega a `develop`.

Cada petición pasa por el mismo middleware que en producción (panel encendido, formularios públicos
apagados) y por la ruta real de la API, sobre un Postgres en memoria. Las rutas se descubren solas:
una ruta nueva del panel entra en los ataques sin tocar el archivo.

| Ataque | Qué se intenta | Resultado esperado |
| --- | --- | --- |
| 1 | Entrar a cada ruta del panel sin sesión o con una cookie inventada | 401 |
| 2 | Saltarse el 2FA (solo contraseña) y adivinar códigos | 401/403; corte con 429 |
| 3 | Un editor que hace de admin: usuarios, auditoría, módulos, newsletter, subir su rol, cerrar sesiones ajenas; campos de más y roles inventados | 403 / 400 |
| 4 | CSRF: peticiones desde otra web con la cookie del admin, sin token, con el token de otra sesión, formularios `text/plain` | 403 |
| 5 | Fuerza bruta de contraseña cambiando de IP, desde una misma IP, y averiguar qué correos existen | bloqueo de la cuenta; 429; misma respuesta |
| 6 | Reusar una sesión cerrada o un enlace de invitación; lanzar la tarea diaria sin clave | rechazado |
| 7 | XSS desde el panel: enlaces `javascript:`, `data:`, `http:`, `//otra-web`; cambiar a mano la ruta de un archivo | 400 |
| 8 | Subir SVG con script, HTML disfrazado de foto o de PDF, ejecutables, nombres con `..` o `/`; cuerpos enormes | 415 / 413 |
| 9 | Formularios públicos (apagados en producción) | 404 |

Resultado del 16-12-2026: los 102 ataques se bloquean; no hizo falta corregir nada.

## 2. Revisión semanal (lunes por la mañana)

`.github/workflows/seguridad.yml`. Busca lo nuevo o lo que no se detectó antes:

- **Dependencias**: OSV-Scanner sobre `package-lock.json`. Las vulnerabilidades revisadas y aceptadas
  están en `osv-scanner.toml`, cada una con su motivo y fecha de caducidad.
- **Código**: CodeQL (`security-extended`, sin los archivos de prueba). GitHub añade reglas con el
  tiempo; los avisos se ven en Security → Code scanning. Primer análisis (16-12-2026): 4 falsos
  positivos descartados allí con su motivo (SHA-1 que exige la API de Have I Been Pwned, SHA-256 de
  tokens aleatorios, el resumen que escribe la revisión) y 2 en archivos de prueba.
- **Web publicada**: `scripts/revision-seguridad.mjs` (unas 45 peticiones espaciadas): cabeceras,
  CSP estricta, cookies, correos en el HTML, archivos internos, mapas de código, HTTPS, que la API
  pide sesión y no abre CORS, que la tarea diaria pide clave y que los formularios siguen apagados.

Se puede lanzar a mano en Actions → Seguridad semanal → Run workflow, y en local:
`node scripts/revision-seguridad.mjs https://whatthea49.vercel.app`.

Lo que no hace, a propósito: fuerza bruta ni escaneos masivos contra producción. Vercel no los
permite y su cortafuegos los corta con una verificación (`x-vercel-mitigated: challenge`; pasó el
16-12-2026 tras unas 200 peticiones seguidas). Por eso no se usa OWASP ZAP: el cortafuegos lo
frenaría. Si la revisión se topa con el cortafuegos, termina «sin conclusión» y no da falsa alarma.

## Si salta un aviso

La revisión programada abre una incidencia en GitHub («Revisión de seguridad semanal: hay avisos»),
o comenta en la que ya esté abierta, con el enlace a la ejecución.

1. **Dependencias**: mirar el aviso (paquete, versión, si llega a producción o solo al build).
   - Hay versión corregida: actualizar en una rama `fix/`, pasar la CI y llevarla a `main`.
   - No se puede explotar aquí: añadir la excepción a `osv-scanner.toml` con su motivo y una
     caducidad de 3 meses como mucho.
2. **Código (CodeQL)**: abrir el aviso en Security → Code scanning. Si es real, corregirlo y añadir
   el ataque a `ataques.test.ts`; si no, descartarlo allí con el motivo.
3. **Web publicada**: el resumen de la ejecución dice qué comprobación falla. Suele ser una cabecera
   de `vercel.json` o un cambio de Vercel.

Cerrar la incidencia cuando la revisión siguiente salga limpia.
