import { envField } from 'astro/config';

/**
 * Esquema de las variables de entorno (astro:env). Se leen en el servidor con
 * `import { NOMBRE } from 'astro:env/server'`, nunca con `process.env`.
 *
 * Todas son `secret`: se leen al ejecutar, no se incrustan en el build. Todas son opcionales,
 * porque la web pública se construye sin backend (RNF-10); cada adaptador comprueba las suyas.
 * Los nombres, con su explicación, están en `.env.example`.
 */
const secret = { context: 'server', access: 'secret' } as const;
const optionalSecret = { ...secret, optional: true } as const;

export const envSchema = {
  // Interruptor del backend: solo "true" lo enciende; sin él, /api/* y /admin/* responden 404
  // (ADR-0002 §1.4). Es texto y no booleano para que una errata lo apague en vez de dar 500 en
  // todas las rutas (parseBackendEnabled, en core/http/backendGate.ts).
  BACKEND_ENABLED: envField.string(optionalSecret),

  // Formularios públicos (contacto, contratación, newsletter): solo "true" los enciende. Sin él,
  // sus rutas dan 404 y no se pintan aunque el backend (panel) esté encendido.
  PUBLIC_FORMS_ENABLED: envField.string(optionalSecret),

  // Base de datos: Postgres en Neon (UE)
  DATABASE_URL: envField.string(optionalSecret),

  // Archivos del panel en este repositorio (ADR-0002 §1.2)
  GITHUB_TOKEN: envField.string(optionalSecret),
  GITHUB_REPO: envField.string(optionalSecret),
  // Sin valor por defecto: sin GITHUB_BRANCH explícita no se escribe en ninguna rama.
  GITHUB_BRANCH: envField.string(optionalSecret),
  // Variables de sistema de Vercel: en una vista previa solo se escribe en su propia rama.
  VERCEL_ENV: envField.string(optionalSecret),
  VERCEL_GIT_COMMIT_REF: envField.string(optionalSecret),

  // Antispam, cifrado de los secretos TOTP y hashes de IP
  ALTCHA_HMAC_KEY: envField.string(optionalSecret),
  TOTP_ENCRYPTION_KEY: envField.string(optionalSecret),
  IP_HASH_SECRET: envField.string(optionalSecret),

  // Publicación y cron
  VERCEL_DEPLOY_HOOK_URL: envField.string({ ...optionalSecret, url: true }),
  CRON_SECRET: envField.string(optionalSecret),

  // Primera cuenta de administración
  ADMIN_BOOTSTRAP_EMAIL: envField.string(optionalSecret),

  // Correo (pospuesto hasta tener dominio, ADR-0002 §1.1)
  RESEND_API_KEY: envField.string(optionalSecret),
  MAIL_FROM: envField.string(optionalSecret),
  MAIL_TO: envField.string(optionalSecret),
};
