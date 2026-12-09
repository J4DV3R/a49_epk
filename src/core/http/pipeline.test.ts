import { z } from 'astro/zod';
import { describe, expect, it, vi } from 'vitest';
import { ConflictError, NotFoundError, TooManyRequestsError } from './errors';
import { createContext, handle, slot, type Step } from './pipeline';
import { json } from './responses';

const get = (path = '/api/x', init?: RequestInit) => new Request(`https://a49.test${path}`, init);

const ok = () => json({ ok: true });

const silent = { log: vi.fn() };

describe('pipeline (Chain of Responsibility)', () => {
  it('ejecuta los pasos en orden y después el handler', async () => {
    const calls: string[] = [];
    const step =
      (name: string): Step =>
      async (_ctx, next) => {
        calls.push(`${name}:antes`);
        const response = await next();
        calls.push(`${name}:después`);
        return response;
      };
    const response = await handle({ request: get() }, [step('a'), step('b')], () => {
      calls.push('handler');
      return ok();
    });
    expect(response.status).toBe(200);
    expect(calls).toEqual(['a:antes', 'b:antes', 'handler', 'b:después', 'a:después']);
  });

  it('un paso puede cortar la cadena respondiendo sin llamar a next()', async () => {
    const handler = vi.fn(ok);
    const after = vi.fn<Step>((_ctx, next) => next());
    const stop: Step = async () => json({ blocked: true }, { status: 418 });
    const response = await handle({ request: get() }, [stop, after], handler);
    expect(response.status).toBe(418);
    expect(after).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it('un HttpError lanzado en un paso corta la cadena con su estado y un código genérico', async () => {
    const handler = vi.fn(ok);
    const fail: Step = async () => {
      throw new TooManyRequestsError(12.2);
    };
    const response = await handle({ request: get() }, [fail], handler, silent);
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('13');
    expect(await response.json()).toEqual({ error: 'rate_limited' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('los errores inesperados dan 500 genérico, sin detalles, y van al log', async () => {
    const log = vi.fn();
    const response = await handle(
      { request: get() },
      [],
      () => {
        throw new Error('SELECT * FROM users: conexión rechazada con la contraseña x');
      },
      { log },
    );
    expect(response.status).toBe(500);
    const body = await response.text();
    expect(JSON.parse(body)).toEqual({ error: 'internal' });
    expect(body).not.toContain('SELECT');
    expect(log).toHaveBeenCalledOnce();
  });

  it('los errores de Zod dan 400 con las rutas de los campos', async () => {
    const response = await handle({ request: get() }, [], () => {
      z.object({ email: z.email(), age: z.number() }).parse({ email: 'x', age: 'y' });
      return ok();
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'invalid', fields: ['email', 'age'] });
  });

  it('mapea los errores de dominio (404, 409)', async () => {
    const notFound = await handle({ request: get() }, [], () => {
      throw new NotFoundError();
    });
    const conflict = await handle({ request: get() }, [], () => {
      throw new ConflictError();
    });
    expect([notFound.status, conflict.status]).toEqual([404, 409]);
  });

  it('todas las respuestas llevan Cache-Control: no-store y ninguna cookie', async () => {
    const response = await handle({ request: get() }, [], () => new Response('hola'));
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Set-Cookie')).toBeNull();
  });

  it('llamar a next() dos veces es un error de programación (500)', async () => {
    const twice: Step = async (_ctx, next) => {
      await next();
      return next();
    };
    const response = await handle({ request: get() }, [twice], ok, silent);
    expect(response.status).toBe(500);
  });
});

describe('contexto de la petición', () => {
  it('lee el cuerpo JSON una sola vez', async () => {
    const request = new Request('https://a49.test/api/x', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ a: 1 }),
    });
    const ctx = createContext({ request });
    expect(await ctx.body()).toEqual({ a: 1 });
    expect(await ctx.body()).toEqual({ a: 1 });
  });

  it('lee formularios (urlencoded) como objeto', async () => {
    const request = new Request('https://a49.test/api/x', {
      method: 'POST',
      body: new URLSearchParams({ name: 'Ana', altcha: 'p' }),
    });
    expect(await createContext({ request }).body()).toEqual({ name: 'Ana', altcha: 'p' });
  });

  it('rechaza JSON mal formado (400), tipos no admitidos (415) y cuerpos grandes (413)', async () => {
    const post = (body: string, type: string) =>
      handle(
        {
          request: new Request('https://a49.test/api/x', {
            method: 'POST',
            headers: { 'content-type': type },
            body,
          }),
        },
        [],
        async (ctx) => json(await ctx.body()),
        { maxBodyBytes: 20 },
      );
    expect((await post('{nope', 'application/json')).status).toBe(400);
    expect((await post('<a/>', 'text/xml')).status).toBe(415);
    expect((await post(JSON.stringify({ text: 'x'.repeat(50) }), 'application/json')).status).toBe(
      413,
    );
  });

  it('sin cuerpo, body() es undefined', async () => {
    expect(await createContext({ request: get() }).body()).toBeUndefined();
  });

  it('usa el mismo instante para toda la petición y la IP de la plataforma', () => {
    const now = new Date('2026-12-08T10:00:00Z');
    const ctx = createContext({ request: get(), now, clientAddress: '203.0.113.7' });
    expect(ctx.now).toBe(now);
    expect(ctx.clientAddress).toBe('203.0.113.7');
    expect(ctx.method).toBe('GET');
    expect(ctx.url.pathname).toBe('/api/x');
  });
});

describe('slot', () => {
  it('comparte datos tipados entre pasos y avisa si falta el paso que los rellena', async () => {
    const user = slot<{ id: string }>('user');
    const ctx = createContext({ request: get() });
    expect(user.peek(ctx)).toBeUndefined();
    expect(() => user.get(ctx)).toThrow(/user/);
    user.set(ctx, { id: 'u1' });
    expect(user.get(ctx)).toEqual({ id: 'u1' });
  });
});
