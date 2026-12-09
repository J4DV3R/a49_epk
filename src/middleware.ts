import { BACKEND_ENABLED } from 'astro:env/server';
import { sequence } from 'astro:middleware';
import { backendGate } from '@core/http/backendGate';

/**
 * Middleware del servidor. Primero, el interruptor del backend (WP3): con
 * `BACKEND_ENABLED=false`, `/api/*` y `/admin/*` dan 404. WP4 añade después la carga de la
 * sesión en `/admin`, `/api/admin` y `/api/account`.
 */
export const onRequest = sequence(backendGate(() => BACKEND_ENABLED));
