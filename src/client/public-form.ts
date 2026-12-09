import { solveChallenge, type Challenge, type ChallengeParameters } from 'altcha-lib';

/**
 * Envío progresivo para los formularios públicos (contacto, contratación y newsletter).
 * Solo se carga cuando `capabilities.mail` está activo; no usa cookies y resuelve el reto
 * ALTCHA PBKDF2 con WebCrypto antes de enviar JSON al endpoint correspondiente.
 */

async function deriveKeyWebCrypto(
  parameters: ChallengeParameters,
  salt: Uint8Array,
  password: Uint8Array,
) {
  const hash = parameters.algorithm.replace('PBKDF2/', '');
  const key = await crypto.subtle.importKey('raw', password as BufferSource, 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: parameters.cost, hash },
    key,
    parameters.keyLength * 8,
  );
  return { parameters: {}, derivedKey: new Uint8Array(bits) };
}

function serializeForm(form: HTMLFormElement): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  const elements = Array.from(form.elements);
  for (const el of elements) {
    if (!(
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement
    )) {
      continue;
    }
    const name = el.name?.trim();
    if (!name) continue;
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      payload[name] = el.checked;
      continue;
    }
    const value = el.value.trim();
    if (value !== '' || el.required) {
      payload[name] = value;
    }
  }
  return payload;
}

async function solveAltchaToken(): Promise<string> {
  const res = await fetch('/api/altcha/challenge', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('challenge_unavailable');
  const challenge = (await res.json()) as Challenge;
  const solution = await solveChallenge({ challenge, deriveKey: deriveKeyWebCrypto });
  if (!solution) throw new Error('challenge_failed');
  return btoa(JSON.stringify({ challenge, solution }));
}

export function initPublicForms(root: ParentNode = document): void {
  const forms = root.querySelectorAll<HTMLFormElement>('form[data-public-form]');
  for (const form of forms) {
    if (form.dataset.bound === 'true') continue;
    form.dataset.bound = 'true';

    const status = form.querySelector<HTMLElement>('[data-form-status]');
    const fallback = form.querySelector<HTMLElement>('[data-form-fallback]');
    const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const endpoint = form.dataset.endpoint ?? '';
    const idleLabel = submitBtn?.textContent ?? '';

    const showStatus = (kind: 'ok' | 'err', text: string) => {
      if (!status) return;
      status.textContent = text;
      status.dataset.kind = kind;
      status.hidden = false;
    };

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!endpoint) return;
      if (status) status.hidden = true;
      if (fallback) fallback.hidden = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = form.dataset.sendingLabel || idleLabel;
      }

      try {
        const body = serializeForm(form);
        const honeypot = typeof body.website === 'string' ? body.website.trim() : '';
        if (!honeypot) {
          body.altcha = await solveAltchaToken();
        }
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(body),
        });
        if (res.ok) {
          form.reset();
          showStatus('ok', form.dataset.okText || 'Enviado.');
          return;
        }
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        const code = data.error ?? 'generic';
        if (code === 'invalid') {
          showStatus('err', form.dataset.errInvalid || form.dataset.errGeneric || 'Error.');
        } else if (code === 'altcha_invalid') {
          showStatus('err', form.dataset.errCaptcha || form.dataset.errGeneric || 'Error.');
        } else {
          showStatus('err', form.dataset.errGeneric || 'Error.');
          if (fallback) fallback.hidden = false;
        }
      } catch {
        showStatus('err', form.dataset.errGeneric || 'Error.');
        if (fallback) fallback.hidden = false;
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = idleLabel;
        }
      }
    });
  }
}

initPublicForms();
