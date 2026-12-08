import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET as redirectGet } from '@/app/[slug]/route';
import { GET as eventsGet } from '@/app/api/events/route';
import { DELETE as deleteLinkById } from '@/app/api/links/[id]/route';
import { GET as listLinks, POST as createLink } from '@/app/api/links/route';
import { closeAllDatabases } from '@/lib/db';

function getCookiePair(response: Response): string {
  const header = response.headers.get('set-cookie');
  if (!header) throw new Error('Missing Set-Cookie header');
  return header.split(';')[0];
}

describe('API route handlers and /[slug] redirect', () => {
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

  it('creates, lists, redirects (302 + no-store + click count), and deletes links for the owner', async () => {
    const createReq = new Request('http://localhost:3000/api/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetUrl: 'https://example.com/articles/minimal-ui',
        customSlug: 'minimal',
      }),
    });

    const createRes = await createLink(createReq);
    expect(createRes.status).toBe(201);
    const cookie = getCookiePair(createRes);
    const createdBody = (await createRes.json()) as {
      link: { id: number; slug: string; targetUrl: string; clicks: number };
    };
    expect(createdBody.link.slug).toBe('minimal');
    expect(createdBody.link.clicks).toBe(0);

    // Duplicate custom slug -> 409 Conflict
    const dupRes = await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          targetUrl: 'https://example.org',
          customSlug: 'MINIMAL',
        }),
      }),
    );
    expect(dupRes.status).toBe(409);
    const dupBody = (await dupRes.json()) as { error: { code: string; field?: string } };
    expect(dupBody.error.code).toBe('SLUG_CONFLICT');
    expect(dupBody.error.field).toBe('customSlug');

    // Redirect 302 with Cache-Control: no-store
    const redirectRes = await redirectGet(new Request('http://localhost:3000/minimal'), {
      params: Promise.resolve({ slug: 'minimal' }),
    });
    expect(redirectRes.status).toBe(302);
    expect(redirectRes.headers.get('location')).toBe('https://example.com/articles/minimal-ui');
    expect(redirectRes.headers.get('cache-control')).toContain('no-store');

    // Verify click increment in GET /api/links for the owner
    const listRes = await listLinks(
      new Request('http://localhost:3000/api/links', { headers: { Cookie: cookie } }),
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      links: Array<{ id: number; slug: string; clicks: number }>;
      stats: { totalLinks: number; totalClicks: number };
    };
    expect(listBody.links).toHaveLength(1);
    expect(listBody.links[0].clicks).toBe(1);
    expect(listBody.stats).toEqual({ totalLinks: 1, totalClicks: 1 });

    // Delete link as owner
    const deleteRes = await deleteLinkById(
      new Request(`http://localhost:3000/api/links/${createdBody.link.id}`, {
        method: 'DELETE',
        headers: { Cookie: cookie },
      }),
      { params: Promise.resolve({ id: String(createdBody.link.id) }) },
    );
    expect(deleteRes.status).toBe(200);
    const deleteBody = (await deleteRes.json()) as { deletedId: number };
    expect(deleteBody.deletedId).toBe(createdBody.link.id);

    // Missing slug -> 404 HTML
    const missingRedirect = await redirectGet(new Request('http://localhost:3000/minimal'), {
      params: Promise.resolve({ slug: 'minimal' }),
    });
    expect(missingRedirect.status).toBe(404);
    expect(missingRedirect.headers.get('content-type')).toContain('text/html');
  });

  it('rejects malformed JSON with 400 and invalid URLs with 422', async () => {
    const badJsonRes = await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      }),
    );
    expect(badJsonRes.status).toBe(400);

    const badUrlRes = await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: 'javascript:alert(1)' }),
      }),
    );
    expect(badUrlRes.status).toBe(422);
    const badUrlBody = (await badUrlRes.json()) as { error: { code: string; field?: string } };
    expect(badUrlBody.error.code).toBe('VALIDATION_ERROR');
    expect(badUrlBody.error.field).toBe('targetUrl');
  });

  it('returns 422 for non-numeric delete IDs and 404 for unknown IDs', async () => {
    const invalidIdRes = await deleteLinkById(
      new Request('http://localhost:3000/api/links/abc', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'abc' }) },
    );
    expect(invalidIdRes.status).toBe(422);

    const notFoundRes = await deleteLinkById(
      new Request('http://localhost:3000/api/links/9999', { method: 'DELETE' }),
      { params: Promise.resolve({ id: '9999' }) },
    );
    expect(notFoundRes.status).toBe(404);
  });

  it('streams owner-scoped link events over SSE and closes cleanly on abort', async () => {
    const seedRes = await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl: 'https://example.com/seed', customSlug: 'seed1' }),
      }),
    );
    const cookie = getCookiePair(seedRes);

    const controller = new AbortController();
    const sseRes = await eventsGet(
      new Request('http://localhost:3000/api/events', {
        headers: { Cookie: cookie },
        signal: controller.signal,
      }),
    );

    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
    expect(sseRes.body).not.toBeNull();

    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();

    const initial = await reader.read();
    expect(decoder.decode(initial.value)).toContain(': connected');

    await createLink(
      new Request('http://localhost:3000/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ targetUrl: 'https://example.com/sse', customSlug: 'live' }),
      }),
    );

    const eventChunk = await reader.read();
    const payloadText = decoder.decode(eventChunk.value);
    expect(payloadText).toContain('data:');
    expect(payloadText).toContain('"type":"link:created"');
    expect(payloadText).toContain('"slug":"live"');

    controller.abort();
    await reader.cancel();
  });
});
