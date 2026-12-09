import { and, desc, eq, gt } from 'drizzle-orm';
import type { MailAdapter } from '@core/adapters/mail';
import { getMailAddresses } from '@core/adapters/mail/config';
import type { Database } from '@core/db';
import { subscribers, suppressionList, type SubscriberRow } from '@core/db/schema';
import { ServiceUnavailableError } from '@core/http/errors';
import { t } from '@core/i18n';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@core/i18n/locales';
import type { SubscriberView } from './schema';
import {
  buildListUnsubscribeHeaders,
  generateToken,
  hashEmail,
  hashToken,
  NEWSLETTER_CONSENT_VERSION,
  normalizeEmail,
  unsubscribeTokenFor,
} from './tokens';

const CONFIRM_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function asLocale(value: string | undefined): Locale {
  return (LOCALES as readonly string[]).includes(value ?? '') ? (value as Locale) : DEFAULT_LOCALE;
}

function escapeCsvCell(raw: string): string {
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function toSubscriberView(row: SubscriberRow): SubscriberView {
  return {
    id: row.id,
    email: row.email,
    locale: asLocale(row.locale),
    status: row.status,
    consent_version: row.consent_version,
    consented_at: row.consented_at,
    confirmed_at: row.confirmed_at ?? null,
    created_at: row.created_at,
  };
}

export class NewsletterService {
  constructor(
    private readonly db: Database,
    private readonly mail: MailAdapter,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Inicia el doble opt-in guardando `pending` con token hasheado (caduca a los 7 días).
   * Ante correos ya confirmados devuelve el mismo estado externo sin revelar duplicados.
   */
  async requestSubscription(
    input: { email: string; locale?: Locale },
    origin: string,
  ): Promise<{ queued: boolean }> {
    const email = normalizeEmail(input.email);
    const locale = asLocale(input.locale);
    const now = this.now();

    const [existing] = await this.db
      .select()
      .from(subscribers)
      .where(eq(subscribers.email, email))
      .limit(1);

    if (existing?.status === 'confirmed') {
      return { queued: false };
    }

    const id = existing?.id ?? crypto.randomUUID();
    const confirmToken = generateToken();
    const confirmHash = hashToken(confirmToken);
    const expiresAt = new Date(now.getTime() + CONFIRM_TTL_MS);
    const unsubToken = unsubscribeTokenFor(id);
    const unsubHash = hashToken(unsubToken);

    if (existing) {
      await this.db
        .update(subscribers)
        .set({
          locale,
          status: 'pending',
          confirm_token_hash: confirmHash,
          confirm_expires_at: expiresAt,
          unsubscribe_token_hash: unsubHash,
          consent_version: NEWSLETTER_CONSENT_VERSION,
          consented_at: now,
        })
        .where(eq(subscribers.id, id));
    } else {
      await this.db.insert(subscribers).values({
        id,
        email,
        locale,
        status: 'pending',
        confirm_token_hash: confirmHash,
        confirm_expires_at: expiresAt,
        unsubscribe_token_hash: unsubHash,
        consent_version: NEWSLETTER_CONSENT_VERSION,
        consented_at: now,
      });
    }

    const base = origin.replace(/\/$/, '');
    const confirmUrl = `${base}/newsletter/confirmar?token=${encodeURIComponent(confirmToken)}`;
    const from = getMailAddresses()?.from;

    const result = await this.mail.send({
      to: email,
      ...(from ? { replyTo: from } : {}),
      subject: t('newsletter.mail.confirmSubject', locale),
      text: t('newsletter.mail.confirmBody', locale, {
        url: confirmUrl,
        version: NEWSLETTER_CONSENT_VERSION,
      }),
      headers: buildListUnsubscribeHeaders(base, unsubToken),
    });

    if (!result.delivered) throw new ServiceUnavailableError();
    return { queued: true };
  }

  /** Confirma el alta si el token existe y no ha caducado; limpia supresión previa si el usuario vuelve a confirmar. */
  async confirmSubscription(token: string): Promise<boolean> {
    const now = this.now();
    const tokenHash = hashToken(token);
    const [row] = await this.db
      .select()
      .from(subscribers)
      .where(
        and(eq(subscribers.confirm_token_hash, tokenHash), gt(subscribers.confirm_expires_at, now)),
      )
      .limit(1);

    if (!row) return false;

    await this.db
      .update(subscribers)
      .set({
        status: 'confirmed',
        confirmed_at: now,
        confirm_token_hash: null,
        confirm_expires_at: null,
      })
      .where(eq(subscribers.id, row.id));

    await this.db
      .delete(suppressionList)
      .where(eq(suppressionList.email_hash, hashEmail(row.email)));
    return true;
  }

  /** Da de baja al suscriptor y guarda solo el hash SHA-256 en `suppression_list`. Idempotente. */
  async unsubscribeByToken(token: string): Promise<boolean> {
    const tokenHash = hashToken(token);
    const [row] = await this.db
      .select()
      .from(subscribers)
      .where(eq(subscribers.unsubscribe_token_hash, tokenHash))
      .limit(1);

    if (!row) return false;

    await this.suppressAndRemove(row);
    return true;
  }

  /** Baja a petición desde el panel, conservando la supresión por hash. */
  async deleteSubscriberById(id: string): Promise<boolean> {
    const [row] = await this.db.select().from(subscribers).where(eq(subscribers.id, id)).limit(1);
    if (!row) return false;
    await this.suppressAndRemove(row);
    return true;
  }

  private async suppressAndRemove(row: SubscriberRow): Promise<void> {
    await this.db
      .insert(suppressionList)
      .values({ email_hash: hashEmail(row.email), reason: 'unsubscribed' })
      .onConflictDoNothing();
    await this.db.delete(subscribers).where(eq(subscribers.id, row.id));
  }

  /** Envía un aviso a los suscriptores confirmados no suprimidos, con cabeceras RFC 8058. */
  async sendAnnouncement(
    input: { subject: string; body: string; locale?: Locale },
    origin: string,
  ): Promise<{ sent: number; skipped: number }> {
    const base = origin.replace(/\/$/, '');
    const condition = input.locale
      ? and(eq(subscribers.status, 'confirmed'), eq(subscribers.locale, input.locale))
      : eq(subscribers.status, 'confirmed');

    const rows = await this.db.select().from(subscribers).where(condition);
    const suppressedRows = await this.db
      .select({ email_hash: suppressionList.email_hash })
      .from(suppressionList);
    const suppressed = new Set(suppressedRows.map((entry) => entry.email_hash));

    let sent = 0;
    let skipped = 0;

    for (const row of rows) {
      if (suppressed.has(hashEmail(row.email))) {
        skipped += 1;
        continue;
      }

      const unsubToken = unsubscribeTokenFor(row.id);
      const expectedHash = hashToken(unsubToken);
      if (row.unsubscribe_token_hash !== expectedHash) {
        await this.db
          .update(subscribers)
          .set({ unsubscribe_token_hash: expectedHash })
          .where(eq(subscribers.id, row.id));
      }

      const rowLocale = asLocale(row.locale);
      const unsubPageUrl = `${base}/newsletter/baja?token=${encodeURIComponent(unsubToken)}`;
      const footer = t('newsletter.mail.unsubscribeFooter', rowLocale, { url: unsubPageUrl });

      const result = await this.mail.send({
        to: row.email,
        subject: input.subject,
        text: `${input.body}\n\n${footer}`,
        headers: buildListUnsubscribeHeaders(base, unsubToken),
      });
      if (result.delivered) sent += 1;
      else skipped += 1;
    }

    return { sent, skipped };
  }

  async listSubscribers(): Promise<SubscriberView[]> {
    const rows = await this.db.select().from(subscribers).orderBy(desc(subscribers.created_at));
    return rows.map(toSubscriberView);
  }

  async getSubscriber(id: string): Promise<SubscriberView | null> {
    const [row] = await this.db.select().from(subscribers).where(eq(subscribers.id, id)).limit(1);
    return row ? toSubscriberView(row) : null;
  }

  /** Exporta los suscriptores a CSV escapando fórmulas peligrosas para hojas de cálculo. */
  async exportSubscribersCsv(): Promise<string> {
    const rows = await this.listSubscribers();
    const header = 'id,email,locale,status,consent_version,consented_at,confirmed_at';
    const lines = rows.map((row) =>
      [
        row.id,
        row.email,
        row.locale,
        row.status,
        row.consent_version,
        row.consented_at.toISOString(),
        row.confirmed_at ? row.confirmed_at.toISOString() : '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    return [header, ...lines].join('\n');
  }
}
