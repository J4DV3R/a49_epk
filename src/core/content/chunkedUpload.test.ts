import { afterAll, beforeAll, expect, it } from 'vitest';
import { uploads, users } from '@core/db/schema';
import { createTestDatabase, type TestDatabase } from '@core/db/testing';
import { MAX_OPEN_UPLOADS_PER_USER, OPEN_UPLOAD_MS, startUpload } from './chunkedUpload';

let t: TestDatabase;

beforeAll(async () => {
  t = await createTestDatabase();
});
afterAll(() => t.close());

it('las subidas que se dejaron a medias no bloquean las siguientes y acaban borradas', async () => {
  const [user] = await t.db
    .insert(users)
    .values({
      email: 'subidas@a49.test',
      name: 'User',
      role: 'editor',
      password_hash: 'h',
      totp_secret_enc: 'e',
    })
    .returning();
  if (!user) throw new Error('expected user');
  const open = (now?: Date) =>
    startUpload(
      t.db,
      user.id,
      {
        filename: 'dossier.pdf',
        content_type: 'application/pdf',
        size: 9_000_000,
        fields: { kind: 'document', version: '1' },
      },
      now,
    );

  for (let i = 0; i < MAX_OPEN_UPLOADS_PER_USER; i++) await open();
  await expect(open()).rejects.toMatchObject({ status: 429 });

  const now = Date.now();
  await expect(open(new Date(now + OPEN_UPLOAD_MS + 1000))).resolves.toBeDefined();
  expect(await t.db.select().from(uploads)).toHaveLength(3);

  await open(new Date(now + 5 * 60 * 60 * 1000));
  expect(await t.db.select().from(uploads)).toHaveLength(1);
});
