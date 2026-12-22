/**
 * Cliente HTTP del panel (`/api/admin/*`, `/api/account/*`): envía `X-CSRF-Token` en
 * mutaciones y devuelve respuestas tipadas con los códigos genéricos de error. Nunca lanza: sin
 * conexión devuelve un error normal (`status: 0`), para que los formularios avisen y no se
 * queden en "Guardando…".
 */
export type AdminApiResult<T = Record<string, unknown>> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; fields?: string[] };

export interface AdminRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
  csrfToken?: string;
  fetchImpl?: typeof fetch;
}

export async function adminRequest<T = Record<string, unknown>>(
  url: string,
  { method = 'GET', body, formData, csrfToken, fetchImpl = fetch }: AdminRequestOptions = {},
): Promise<AdminApiResult<T>> {
  const headers: Record<string, string> = {};
  let payload: BodyInit | undefined;

  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  if (csrfToken && method !== 'GET') {
    headers['X-CSRF-Token'] = csrfToken;
  }

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method,
      headers,
      credentials: 'same-origin',
      ...(payload !== undefined ? { body: payload } : {}),
    });
  } catch {
    return { ok: false, status: 0, code: 'network' };
  }

  if (response.status === 204) {
    return { ok: true, status: 204, data: {} as T };
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const code = typeof data.error === 'string' ? data.error : 'internal';
    const fields = Array.isArray(data.fields) ? data.fields.map(String) : undefined;
    return {
      ok: false,
      status: response.status,
      code,
      ...(fields ? { fields } : {}),
    };
  }

  return { ok: true, status: response.status, data: data as T };
}
