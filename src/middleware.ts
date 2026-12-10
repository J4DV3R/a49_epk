import { BACKEND_ENABLED, PUBLIC_FORMS_ENABLED } from 'astro:env/server';
import { sequence } from 'astro:middleware';
import { getAuthRuntime } from '@core/auth';
import { sessionLoader } from '@core/auth/middleware';
import {
  backendGate,
  noStoreForBackend,
  originCheck,
  parseBackendEnabled,
  parsePublicFormsEnabled,
  publicFormsGate,
} from '@core/http/backendGate';

/**
 * Middleware del servidor (WP3 + WP4), en este orden:
 * 1. `no-store` en toda respuesta de `/api` y `/admin`;
 * 2. interruptor del backend: sin `BACKEND_ENABLED=true`, `/api/*` y `/admin/*` dan 404;
 *    y sin `PUBLIC_FORMS_ENABLED=true`, también las rutas de los formularios públicos (contacto,
 *    contratación, newsletter y ALTCHA): así se enciende solo el panel;
 * 3. comprobación de origen de las peticiones que modifican datos (sustituye a
 *    `security.checkOrigin` de Astro, desactivado en `astro.config.ts`);
 * 4. carga de la sesión en `/admin`, `/api/admin` y `/api/account` (`locals.principal`).
 */
let enabled: boolean | undefined;
const isBackendEnabled = () => (enabled ??= parseBackendEnabled(BACKEND_ENABLED));
let formsEnabled: boolean | undefined;
const arePublicFormsEnabled = () =>
  (formsEnabled ??= parsePublicFormsEnabled(PUBLIC_FORMS_ENABLED));

export const onRequest = sequence(
  noStoreForBackend(),
  backendGate(isBackendEnabled),
  publicFormsGate(arePublicFormsEnabled),
  originCheck(),
  sessionLoader((token, now) => getAuthRuntime().sessions.resolve(token, now)),
);
