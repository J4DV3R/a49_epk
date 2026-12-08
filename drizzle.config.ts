import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// Esquema y migraciones de la base de datos (WP3). `db:generate` solo lee el esquema;
// `db:migrate` necesita DATABASE_URL (en .env en local; ver .env.example).
const SCHEMA_DIR = './src/core/db/schema';

if (existsSync('.env')) process.loadEnvFile('.env');

if (!existsSync(SCHEMA_DIR)) {
  throw new Error(`Aún no hay esquema de base de datos en ${SCHEMA_DIR} (llega en WP3).`);
}

const url = process.env.DATABASE_URL;
if (!url && process.argv.includes('migrate')) {
  throw new Error(
    'Falta DATABASE_URL: defínela en .env (ver .env.example) para aplicar migraciones.',
  );
}

export default defineConfig({
  dialect: 'postgresql',
  schema: SCHEMA_DIR,
  out: './src/core/db/migrations',
  dbCredentials: { url: url ?? '' },
});
