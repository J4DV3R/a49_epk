import { z } from 'astro/zod';
import { ROLES } from '@core/domain/types';
import { MODULE_KEY_PATTERN } from '@core/modules';

/** Esquemas Zod compartidos para los endpoints de autenticación, cuenta y panel (WP4). */

export const emailSchema = z.string().trim().max(254).pipe(z.email());

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(256),
});

export const twoFactorSchema = z.strictObject({
  code: z.string().trim().min(1).max(64),
  recovery: z.boolean().optional(),
});

export const acceptInviteSchema = z.strictObject({
  token: z.string().trim().min(16).max(256),
  password: z.string().min(1).max(256),
  totpSecret: z
    .string()
    .trim()
    .regex(/^[A-Z2-7]{32,128}=*$/i, 'Secreto TOTP Base32 no válido'),
  totpCode: z.string().trim().min(6).max(16),
});

export const passwordResetSchema = z.strictObject({
  token: z.string().trim().min(16).max(256),
  password: z.string().min(1).max(256),
});

export const deleteAccountSchema = z.strictObject({
  password: z.string().min(1).max(256),
});

export const inviteUserSchema = z.strictObject({
  email: emailSchema,
  name: z.string().trim().min(1).max(120),
  role: z.enum(ROLES).default('editor'),
});

export const updateUserRoleSchema = z.strictObject({
  role: z.enum(ROLES),
});

export const updateModulesSchema = z.record(
  z.string().regex(MODULE_KEY_PATTERN),
  z.strictObject({
    enabled: z.boolean().optional(),
    order: z.int().optional(),
  }),
);
