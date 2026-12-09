import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createInvitation, type CreatedInvitation } from '@core/auth/invitations';
import { emailSchema } from '@core/auth/schemas';
import { countActiveAdmins } from '@core/auth/users';
import { createNeonDatabase, type Database } from '@core/db/client';

/**
 * Arranque de la primera cuenta de administración (ADR-0002 §1.1, CU-12).
 * Crea una invitación de un solo uso (48 h) con rol `admin` e imprime el enlace para entregar
 * en mano o abrir en el navegador.
 *
 * Uso:
 *   npm run admin:bootstrap -- --email admin@ejemplo.es --name "Ana" --origin https://a-49.vercel.app
 */
export interface BootstrapOptions {
  email: string;
  name?: string;
  force?: boolean;
  now?: Date;
}

export async function bootstrapAdmin(
  db: Database,
  options: BootstrapOptions,
): Promise<CreatedInvitation> {
  const email = emailSchema.parse(options.email);
  const adminCount = await countActiveAdmins(db);
  if (adminCount > 0 && !options.force) {
    throw new Error(
      'Ya existe al menos una cuenta admin activa. Pasa --force si quieres generar otra invitación admin.',
    );
  }
  return createInvitation(
    db,
    {
      email,
      name: options.name?.trim() || 'Administración A-49',
      role: 'admin',
      invitedBy: null,
    },
    options.now ?? new Date(),
  );
}

function readArg(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  return args[index + 1];
}

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const args = process.argv.slice(2);

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('Falta DATABASE_URL: defínela en .env o en el entorno.');
  }

  const email = (readArg(args, '--email') ?? process.env.ADMIN_BOOTSTRAP_EMAIL ?? '').trim();
  if (!email) {
    throw new Error('Falta el correo: usa ADMIN_BOOTSTRAP_EMAIL en .env o pasa --email <correo>.');
  }

  const name = readArg(args, '--name');
  const origin = (readArg(args, '--origin') ?? 'http://localhost:4321').replace(/\/+$/, '');
  const force = args.includes('--force');

  const db = createNeonDatabase(databaseUrl);
  const created = await bootstrapAdmin(db, {
    email,
    ...(name ? { name } : {}),
    force,
  });

  console.log('');
  console.log('Invitación de administración creada (válida durante 48 horas, un solo uso):');
  console.log(`  Correo: ${created.email}`);
  console.log(`  Nombre: ${created.name}`);
  console.log(`  Caduca: ${created.expiresAt.toISOString()}`);
  console.log(`  Enlace: ${origin}${created.acceptPath}`);
  console.log('');
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((error: unknown) => {
    console.error('[admin:bootstrap]', error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
