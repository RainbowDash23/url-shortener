import { z } from 'zod';
import { ValidationError } from '@/lib/errors';

export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'api',
  '_next',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml',
  'health',
  'events',
  'static',
]);

const MAX_URL_LENGTH = 2048;
const SLUG_REGEX = /^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/;

function isValidHttpUrl(value: string): boolean {
  if (value.length > MAX_URL_LENGTH) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (!host) {
    return false;
  }

  // Allow localhost or hostnames with a valid dot-separated domain / IPv4
  if (host === 'localhost') {
    return true;
  }

  if (host.startsWith('[') && host.endsWith(']')) {
    return true;
  }

  return host.includes('.') && !host.startsWith('.') && !host.endsWith('.');
}

const createLinkSchema = z.object({
  targetUrl: z
    .string({ required_error: 'Ingresa una URL de destino.' })
    .transform((v) => v.trim())
    .refine((v) => v.length > 0, {
      message: 'Ingresa una URL de destino.',
    })
    .refine((v) => v.length <= MAX_URL_LENGTH, {
      message: `La URL no puede superar ${MAX_URL_LENGTH} caracteres.`,
    })
    .refine((v) => isValidHttpUrl(v), {
      message: 'Ingresa una URL válida que comience con http:// o https://.',
    }),
  customSlug: z
    .string()
    .optional()
    .transform((v) => {
      if (typeof v !== 'string') return undefined;
      const trimmed = v.trim();
      return trimmed.length === 0 ? undefined : trimmed;
    })
    .superRefine((slug, ctx) => {
      if (slug === undefined) return;

      if (slug.length < 2 || slug.length > 40) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'El alias debe tener entre 2 y 40 caracteres.',
        });
        return;
      }

      if (!SLUG_REGEX.test(slug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Usa solo letras, números y guiones simples (sin espacios ni barras).',
        });
        return;
      }

      if (RESERVED_SLUGS.has(slug.toLowerCase())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `El alias "/${slug}" está reservado por el sistema.`,
        });
      }
    }),
});

export interface CreateLinkInput {
  targetUrl: string;
  customSlug?: string;
}

export function validateCreateLinkInput(raw: unknown): CreateLinkInput {
  const parsed = createLinkSchema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const field = firstIssue?.path[0];
    throw new ValidationError(
      firstIssue?.message ?? 'Los datos enviados no son válidos.',
      typeof field === 'string' ? field : undefined,
    );
  }

  return {
    targetUrl: parsed.data.targetUrl,
    customSlug: parsed.data.customSlug,
  };
}

export function parsePositiveIntId(raw: string): number {
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new ValidationError('El identificador del enlace debe ser un entero positivo.', 'id');
  }

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new ValidationError('El identificador del enlace no es válido.', 'id');
  }

  return parsed;
}
