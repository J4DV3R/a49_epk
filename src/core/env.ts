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
  // Interruptor del backend: con false, /api/* y /admin/* responden 404 (ADR-0002 §1.4)
  BACKEND_ENABLED: envField.boolean({ ...secret, default: false }),

  // Base de datos: Postgres en Neon (UE)
  DATABASE_URL: envField.string(optionalSecret),

  // Archivos del panel en este repositorio (ADR-0002 §1.2)
  GITHUB_TOKEN: envField.string(optionalSecret),
  GITHUB_REPO: envField.string(optionalSecret),
  GITHUB_BRANCH: envField.string({ ...secret, default: 'main' }),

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
