import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET as redirectGet } from '@/app/[slug]/route';
import { GET as eventsGet } from '@/app/api/events/route';
import { DELETE as deleteLinkById } from '@/app/api/links/[id]/route';
import { GET as listLinks, POST as createLink } from '@/app/api/links/route';
import { closeAllDatabases } from '@/lib/db';
import {
  OWNER_COOKIE_NAME,
  buildOwnerSetCookieHeader,
  generateOwnerToken,
  hashOwnerToken,
  resolveOwnerIdFromCookieHeader,
} from '@/lib/owner-session';

function extractSessionCookie(response: Response): string {
  const setCookie = response.headers.get('set-cookie');
  if (!setCookie) {
    throw new Error('Expected Set-Cookie header on link creation');
  }
  return setCookie.split(';')[0];
}

describe('Per-user link isolation, HttpOnly session cookie, and anti-IDOR enforcement', () => {
  const originalDbPath = process.env.DATABASE_PATH;

  beforeEach(() => {
    closeAllDatabases();
    process.env.DATABASE_PATH = ':memory:';
  });

  afterEach(() => {
    closeAllDatabases();
    if (originalDbPath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = originalDbPath;
    }
  });

  it('generates 256-bit random tokens, hashes them with SHA-256, and sets HttpOnly SameSite=Lax flags', () => {
    const tokenA = generateOwnerToken();
    const tokenB = generateOwnerToken();
    expect(tokenA).not.toBe(tokenB);
    expect(tokenA.length).toBeGreaterThanOrEqual(40);

    const hashA = hashOwnerToken(tokenA);
    expect(hashA).toHaveLength(64);
    expect(hashA).not.toBe(tokenA);
    expect(resolveOwnerIdFromCookieHeader(`${OWNER_COOKIE_NAME}=${tokenA}`)).toBe(hashA);
    expect(resolveOwnerIdFromCookieHeader(`${OWNER_COOKIE_NAME}=short-invalid`)).toBeNull();

    const prodHeader = buildOwnerSetCookieHeader(tokenA, true);
    expect(prodHeader).toContain('HttpOnly');
    expect(prodHeader).toContain('SameSite=Lax');
    expect(prodHeader).toContain('Secure');
  });

  it('prevents User B from seeing or deleting User A links (IDOR), while keeping /[slug] redirect public', async () => {
    // Brand-new visitor without cookie sees an empty list
    const anonList = await listLinks(new Request('http://localhost:3000/api/links'));
    expect(anonList.status).toBe(200);
    expect(anonList.headers.get('cache-control')).toContain('private');
    expect(anonList.headers.get('vary')).toContain('Cookie');
    const anonBody = (await anonList.json()) as { links: unknown[] };
    expect(anonBody.links).toEqual([]);

    // User A creates a private link and receives an HttpOnly owner cookie
    const createA = await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: 'https://example.com/user-a-secret', customSlug: 'only-a' }),
      }),
    );
    expect(createA.status).toBe(201);
    const setCookieA = createA.headers.get('set-cookie') ?? '';
    expect(setCookieA).toContain(`${OWNER_COOKIE_NAME}=`);
    expect(setCookieA).toContain('HttpOnly');

    const cookieA = extractSessionCookie(createA);
    const bodyA = (await createA.json()) as {
      link: { id: number; slug: string; ownerId?: unknown };
    };
    // Sensitive Data Exposure check: ownerId must never leak into API JSON
    expect(bodyA.link.ownerId).toBeUndefined();

    // User B creates their own link and receives a distinct cookie
    const createB = await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: 'https://example.com/user-b-link', customSlug: 'only-b' }),
      }),
    );
    expect(createB.status).toBe(201);
    const cookieB = extractSessionCookie(createB);
    expect(cookieB).not.toBe(cookieA);

    // User A only sees 'only-a'
    const listA = await listLinks(
      new Request('http://localhost:3000/api/links', { headers: { Cookie: cookieA } }),
    );
    const listBodyA = (await listA.json()) as { links: Array<{ slug: string }> };
    expect(listBodyA.links.map((l) => l.slug)).toEqual(['only-a']);

    // User B only sees 'only-b'
    const listB = await listLinks(
      new Request('http://localhost:3000/api/links', { headers: { Cookie: cookieB } }),
    );
    const listBodyB = (await listB.json()) as { links: Array<{ slug: string }> };
    expect(listBodyB.links.map((l) => l.slug)).toEqual(['only-b']);

    // IDOR test: User B attempts to DELETE User A's link ID -> rejected with 404
    const idorDelete = await deleteLinkById(
      new Request(`http://localhost:3000/api/links/${bodyA.link.id}`, {
        method: 'DELETE',
        headers: { Cookie: cookieB },
      }),
      { params: Promise.resolve({ id: String(bodyA.link.id) }) },
    );
    expect(idorDelete.status).toBe(404);

    // Anonymous visitor (no cookie) still gets redirected publicly via GET /only-a
    const publicRedirect = await redirectGet(new Request('http://localhost:3000/only-a'), {
      params: Promise.resolve({ slug: 'only-a' }),
    });
    expect(publicRedirect.status).toBe(302);
    expect(publicRedirect.headers.get('location')).toBe('https://example.com/user-a-secret');

    // User A sees the click incremented to 1, while User B still cannot see User A's link
    const listAAfter = await (
      await listLinks(
        new Request('http://localhost:3000/api/links', { headers: { Cookie: cookieA } }),
      )
    ).json();
    expect((listAAfter as { links: Array<{ clicks: number }> }).links[0].clicks).toBe(1);

    // User A can legitimately delete their own link
    const validDelete = await deleteLinkById(
      new Request(`http://localhost:3000/api/links/${bodyA.link.id}`, {
        method: 'DELETE',
        headers: { Cookie: cookieA },
      }),
      { params: Promise.resolve({ id: String(bodyA.link.id) }) },
    );
    expect(validDelete.status).toBe(200);
  });

  it('blocks cross-origin state-changing requests (CSRF defense-in-depth)', async () => {
    const csrfPost = await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Host: 'lioshort.vercel.app',
          Origin: 'https://evil.example.com',
        },
        body: JSON.stringify({ targetUrl: 'https://example.com' }),
      }),
    );
    expect(csrfPost.status).toBe(403);
  });

  it('isolates SSE events so User A never receives User B link events', async () => {
    const createA = await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: 'https://example.com/a', customSlug: 'sse-a' }),
      }),
    );
    const cookieA = extractSessionCookie(createA);

    const controller = new AbortController();
    const sseRes = await eventsGet(
      new Request('http://localhost:3000/api/events', {
        headers: { Cookie: cookieA },
        signal: controller.signal,
      }),
    );
    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();

    // Consume initial ': connected'
    await reader.read();

    // User B creates a link (must NOT appear on User A's stream)
    await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: 'https://example.com/b', customSlug: 'sse-b' }),
      }),
    );

    // User A creates another link (MUST be the very next event User A receives)
    await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieA },
        body: JSON.stringify({ targetUrl: 'https://example.com/a2', customSlug: 'sse-a2' }),
      }),
    );

    const nextChunk = decoder.decode((await reader.read()).value);
    expect(nextChunk).toContain('"slug":"sse-a2"');
    expect(nextChunk).not.toContain('sse-b');

    controller.abort();
    await reader.cancel();
  });
});
