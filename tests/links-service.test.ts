import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase, type SqliteDatabase } from '@/lib/db';
import { NotFoundError, SlugConflictError } from '@/lib/errors';
import { subscribeOwnerLinkEvents, type LinkEvent } from '@/lib/events';
import { LinksRepository } from '@/lib/links-repository';
import { LinksService } from '@/lib/links-service';

const OWNER_A = 'owner-hash-a';
const OWNER_B = 'owner-hash-b';

describe('LinksService with embedded SQLite and per-owner isolation', () => {
  let db: SqliteDatabase;
  let service: LinksService;

  beforeEach(() => {
    db = createDatabase(':memory:');
    service = new LinksService(new LinksRepository(db));
  });

  afterEach(() => {
    db.close();
  });

  it('creates a short link with an auto-generated 6-character slug and emits owner-scoped link:created', async () => {
    const receivedA: LinkEvent[] = [];
    const receivedB: LinkEvent[] = [];
    const unsubA = subscribeOwnerLinkEvents(OWNER_A, (event) => receivedA.push(event));
    const unsubB = subscribeOwnerLinkEvents(OWNER_B, (event) => receivedB.push(event));

    const created = await service.createShortLink(
      { targetUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/302' },
      OWNER_A,
    );

    unsubA();
    unsubB();

    expect(created.id).toBeGreaterThan(0);
    expect(created.slug).toHaveLength(6);
    expect(created.targetUrl).toBe('https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/302');
    expect(created.clicks).toBe(0);
    expect(created.lastClickAt).toBeNull();
    expect(receivedA).toEqual([{ type: 'link:created', payload: { link: created } }]);
    expect(receivedB).toHaveLength(0);
  });

  it('creates a custom slug and rejects case-insensitive duplicates across owners with SlugConflictError', async () => {
    const first = await service.createShortLink(
      { targetUrl: 'https://nextjs.org/docs', customSlug: 'Docs-Next' },
      OWNER_A,
    );
    expect(first.slug).toBe('Docs-Next');

    await expect(
      service.createShortLink(
        { targetUrl: 'https://react.dev', customSlug: 'docs-next' },
        OWNER_B,
      ),
    ).rejects.toThrow(SlugConflictError);
  });

  it('retries auto-generated slug collisions automatically', async () => {
    const generator = vi
      .fn<() => string>()
      .mockReturnValueOnce('abc234')
      .mockReturnValueOnce('abc234')
      .mockReturnValueOnce('xyz789');

    const collidingService = new LinksService(new LinksRepository(db), {
      generateSlug: generator,
    });

    const first = await collidingService.createShortLink(
      { targetUrl: 'https://example.com/1' },
      OWNER_A,
    );
    const second = await collidingService.createShortLink(
      { targetUrl: 'https://example.com/2' },
      OWNER_A,
    );

    expect(first.slug).toBe('abc234');
    expect(second.slug).toBe('xyz789');
    expect(generator).toHaveBeenCalledTimes(3);
  });

  it('atomically increments click count publicly and notifies only the owner', async () => {
    const created = await service.createShortLink(
      { targetUrl: 'https://sqlite.org/wal.html', customSlug: 'wal' },
      OWNER_A,
    );

    const receivedA: LinkEvent[] = [];
    const receivedB: LinkEvent[] = [];
    const unsubA = subscribeOwnerLinkEvents(OWNER_A, (event) => receivedA.push(event));
    const unsubB = subscribeOwnerLinkEvents(OWNER_B, (event) => receivedB.push(event));

    const firstHit = await service.resolveSlugAndRecordClick('WAL');
    const secondHit = await service.resolveSlugAndRecordClick('wal');
    const missing = await service.resolveSlugAndRecordClick('does-not-exist');

    unsubA();
    unsubB();

    expect(firstHit?.id).toBe(created.id);
    expect(firstHit?.clicks).toBe(1);
    expect(firstHit?.lastClickAt).not.toBeNull();
    expect(secondHit?.clicks).toBe(2);
    expect(missing).toBeNull();
    expect(receivedA.filter((e) => e.type === 'link:clicked')).toHaveLength(2);
    expect(receivedB).toHaveLength(0);
  });

  it('lists only links belonging to the requesting owner with isolated stats', async () => {
    const a1 = await service.createShortLink(
      { targetUrl: 'https://example.com/a1', customSlug: 'first-a' },
      OWNER_A,
    );
    const a2 = await service.createShortLink(
      { targetUrl: 'https://example.com/a2', customSlug: 'second-a' },
      OWNER_A,
    );
    await service.createShortLink(
      { targetUrl: 'https://example.com/b1', customSlug: 'only-b' },
      OWNER_B,
    );

    await service.resolveSlugAndRecordClick('first-a');
    await service.resolveSlugAndRecordClick('first-a');
    await service.resolveSlugAndRecordClick('only-b');

    const resA = await service.getLinksForOwner(OWNER_A);
    expect(resA.links.map((l) => l.id)).toEqual([a2.id, a1.id]);
    expect(resA.stats).toEqual({ totalLinks: 2, totalClicks: 2 });

    const resNull = await service.getLinksForOwner(null);
    expect(resNull).toEqual({ links: [], stats: { totalLinks: 0, totalClicks: 0 } });
  });

  it('enforces ownership on delete and prevents cross-owner deletion (IDOR)', async () => {
    const created = await service.createShortLink(
      { targetUrl: 'https://example.com/delete-me', customSlug: 'bye' },
      OWNER_A,
    );

    // Owner B cannot delete Owner A's link
    await expect(service.removeLinkForOwner(created.id, OWNER_B)).rejects.toThrow(NotFoundError);
    await expect(service.removeLinkForOwner(created.id, null)).rejects.toThrow(NotFoundError);

    const receivedA: LinkEvent[] = [];
    const unsubA = subscribeOwnerLinkEvents(OWNER_A, (event) => receivedA.push(event));
    const deletedId = await service.removeLinkForOwner(created.id, OWNER_A);
    unsubA();

    expect(deletedId).toBe(created.id);
    expect(receivedA).toEqual([{ type: 'link:deleted', payload: { id: created.id } }]);
    expect((await service.getLinksForOwner(OWNER_A)).links).toHaveLength(0);
    await expect(service.removeLinkForOwner(created.id, OWNER_A)).rejects.toThrow(NotFoundError);
  });
});
