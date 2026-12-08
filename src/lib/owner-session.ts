import { createHash, randomBytes } from 'node:crypto';

export const OWNER_COOKIE_NAME = 'lioshort_sid';
export const OWNER_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

export function generateOwnerToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashOwnerToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function isValidOwnerToken(value: string | undefined | null): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

export function readOwnerTokenFromCookieHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const name = part.slice(0, eqIndex).trim();
    if (name !== OWNER_COOKIE_NAME) continue;

    const rawValue = part.slice(eqIndex + 1).trim();
    if (isValidOwnerToken(rawValue)) {
      return rawValue;
    }
    return null;
  }

  return null;
}

export function resolveOwnerIdFromCookieValue(value: string | undefined): string | null {
  if (!isValidOwnerToken(value)) return null;
  return hashOwnerToken(value);
}

export function resolveOwnerIdFromCookieHeader(cookieHeader: string | null): string | null {
  const token = readOwnerTokenFromCookieHeader(cookieHeader);
  if (!token) return null;
  return hashOwnerToken(token);
}

export function isSecureRequest(request: Request): boolean {
  const forwardedProto = request.headers.get('x-forwarded-proto');
  if (forwardedProto) {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return process.env.NODE_ENV === 'production';
  }
}

export function buildOwnerSetCookieHeader(token: string, isSecure: boolean): string {
  const parts = [
    `${OWNER_COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${OWNER_COOKIE_MAX_AGE}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

/**
 * Defense-in-depth CSRF check for cookie-authenticated write operations.
 * If an Origin header is supplied by the browser, verify its host matches the target host.
 */
export function isSameOriginRequest(request: Request): boolean {
  const originHeader = request.headers.get('origin');
  if (!originHeader) {
    return true;
  }

  let originHost: string;
  try {
    originHost = new URL(originHeader).host.toLowerCase();
  } catch {
    return false;
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0].trim().toLowerCase();
  const hostHeader = request.headers.get('host')?.trim().toLowerCase();
  let urlHost: string | undefined;
  try {
    urlHost = new URL(request.url).host.toLowerCase();
  } catch {
    urlHost = undefined;
  }

  const expectedHost = forwardedHost || hostHeader || urlHost;
  if (!expectedHost) {
    return false;
  }

  return originHost === expectedHost;
}
