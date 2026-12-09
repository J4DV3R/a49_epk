import type { z } from 'astro/zod';
import { ValidationError } from '../errors';
import { slot, type PipelineContext, type Step } from '../pipeline';
import { issuePaths } from '../responses';

/** Paso que valida y además da acceso tipado a los datos validados. */
export type ValidateStep<T> = Step & { get(ctx: PipelineContext): T };

export interface ValidateOptions {
  /** De dónde salen los datos: el cuerpo (por defecto) o la query string. */
  source?: 'body' | 'query';
}

/**
 * Validación con Zod en el servidor (RNF-05). El esquema es el del módulo (`schema.ts`), que
 * refina la base de `drizzle-zod`. Si falla, responde 400 `invalid` con las rutas de los
 * campos, sin mensajes ni valores.
 *
 *     const input = validate(contactSchema);
 *     export const POST = pipeline(input)(async (ctx) => { const data = input.get(ctx); … });
 */
export function validate<S extends z.ZodType>(
  schema: S,
  { source = 'body' }: ValidateOptions = {},
): ValidateStep<z.output<S>> {
  const data = slot<z.output<S>>('validated');

  const step: Step = async (ctx, next) => {
    const raw = source === 'query' ? Object.fromEntries(ctx.url.searchParams) : await ctx.body();
    const result = await schema.safeParseAsync(raw ?? {});
    if (!result.success) throw new ValidationError(issuePaths(result.error));
    data.set(ctx, result.data);
    return next();
  };

  return Object.assign(step, { get: data.get });
}
