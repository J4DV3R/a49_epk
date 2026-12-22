/**
 * Cliente mínimo de las pantallas de acceso de WP4 (`/admin/*`).
 * Envía peticiones JSON a `/api/auth/*`, aplica `X-CSRF-Token` cuando hay sesión y traduce los
 * códigos genéricos de la API a los mensajes configurados en `data-err-*`. Sin conexión no lanza:
 * devuelve `network`, que se enseña con el mensaje genérico.
 */

export interface AuthErrorMessages {
  weak_password?: string;
  compromised_password?: string;
  rate_limited?: string;
  unauthorized?: string;
  mismatch?: string;
  generic?: string;
}

export function readErrorMessages(el: HTMLElement): AuthErrorMessages {
  return {
    weak_password: el.dataset.errWeak,
    compromised_password: el.dataset.errCompromised,
    rate_limited: el.dataset.errRate,
    unauthorized: el.dataset.errInvalid,
    mismatch: el.dataset.errMismatch,
    generic: el.dataset.errGeneric,
  };
}

export function resolveErrorMessage(code: string | undefined, messages: AuthErrorMessages): string {
  if (code === 'weak_password' && messages.weak_password) return messages.weak_password;
  if (code === 'compromised_password' && messages.compromised_password) {
    return messages.compromised_password;
  }
  if (code === 'rate_limited' && messages.rate_limited) return messages.rate_limited;
  if (
    (code === 'unauthorized' || code === 'invalid_totp' || code === 'invalid_token') &&
    messages.unauthorized
  ) {
    return messages.unauthorized;
  }
  return messages.generic ?? 'Error';
}

export async function postJson(
  url: string,
  payload: unknown,
  csrfToken?: string,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; code: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      credentials: 'same-origin',
      body: JSON.stringify(payload),
    });
  } catch {
    return { ok: false, code: 'network' };
  }

  if (response.status === 204) return { ok: true, data: {} };
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    return { ok: false, code: typeof data.error === 'string' ? data.error : 'internal' };
  }
  return { ok: true, data };
}

export function showError(box: HTMLElement | null, message: string): void {
  if (!box) return;
  box.textContent = message;
  box.hidden = false;
}

export function clearError(box: HTMLElement | null): void {
  if (!box) return;
  box.textContent = '';
  box.hidden = true;
}
