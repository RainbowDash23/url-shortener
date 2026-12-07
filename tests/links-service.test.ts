import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase, type SqliteDatabase } from '@/lib/db';
import { NotFoundError, SlugConflictError } from '@/lib/errors';
import { subscribeLinkEvents, type LinkEvent } from '@/lib/events';
import { LinksRepository } from '@/lib/links-repository';
import { LinksService } from '@/lib/links-service';

describe('LinksService with embedded SQLite', () => {
  let db: SqliteDatabase;
  let service: LinksService;

  beforeEach(() => {
    db = createDatabase(':memory:');
    service = new LinksService(new LinksRepository(db));
  });

  afterEach(() => {
    db.close();
  });

  it('creates a short link with an auto-generated 6-character slug and emits link:created', async () => {
    const received: LinkEvent[] = [];
    const unsubscribe = subscribeLinkEvents((event) => received.push(event));

    const created = await service.createShortLink({
      targetUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/302',
    });

    unsubscribe();

    expect(created.id).toBeGreaterThan(0);
    expect(created.slug).toHaveLength(6);
    expect(created.targetUrl).toBe('https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/302');
    expect(created.clicks).toBe(0);
    expect(created.lastClickAt).toBeNull();
    expect(received).toHaveLength(1);
    expect(received[0]).toEqual({ type: 'link:created', payload: { link: created } });
  });

  it('creates a custom slug and rejects case-insensitive duplicates with SlugConflictError', async () => {
    const first = await service.createShortLink({
      targetUrl: 'https://nextjs.org/docs',
      customSlug: 'Docs-Next',
    });
    expect(first.slug).toBe('Docs-Next');

    await expect(
      service.createShortLink({
        targetUrl: 'https://react.dev',
        customSlug: 'docs-next',
      }),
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

    const first = await collidingService.createShortLink({ targetUrl: 'https://example.com/1' });
    const second = await collidingService.createShortLink({ targetUrl: 'https://example.com/2' });

    expect(first.slug).toBe('abc234');
    expect(second.slug).toBe('xyz789');
    expect(generator).toHaveBeenCalledTimes(3);
  });

  it('atomically increments click count and emits link:clicked on resolve', async () => {
    const created = await service.createShortLink({
      targetUrl: 'https://sqlite.org/wal.html',
      customSlug: 'wal',
    });

    const received: LinkEvent[] = [];
    const unsubscribe = subscribeLinkEvents((event) => received.push(event));

    const firstHit = await service.resolveSlugAndRecordClick('WAL');
    const secondHit = await service.resolveSlugAndRecordClick('wal');
    const missing = await service.resolveSlugAndRecordClick('does-not-exist');

    unsubscribe();

    expect(firstHit?.id).toBe(created.id);
    expect(firstHit?.clicks).toBe(1);
    expect(firstHit?.lastClickAt).not.toBeNull();
    expect(secondHit?.clicks).toBe(2);
    expect(missing).toBeNull();
    expect(received.filter((e) => e.type === 'link:clicked')).toHaveLength(2);
  });

  it('lists links newest first with accurate aggregate stats', async () => {
    const a = await service.createShortLink({ targetUrl: 'https://example.com/a', customSlug: 'first' });
    const b = await service.createShortLink({ targetUrl: 'https://example.com/b', customSlug: 'second' });
    await service.resolveSlugAndRecordClick('first');
    await service.resolveSlugAndRecordClick('first');
    await service.resolveSlugAndRecordClick('second');

    const { links, stats } = await service.getAllLinks();
    expect(links.map((l) => l.id)).toEqual([b.id, a.id]);
    expect(stats).toEqual({ totalLinks: 2, totalClicks: 3 });
  });

  it('deletes an existing link, emits link:deleted, and throws NotFoundError when missing', async () => {
    const created = await service.createShortLink({
      targetUrl: 'https://example.com/delete-me',
      customSlug: 'bye',
    });

    const received: LinkEvent[] = [];
    const unsubscribe = subscribeLinkEvents((event) => received.push(event));

    const deletedId = await service.removeLink(created.id);
    unsubscribe();

    expect(deletedId).toBe(created.id);
    expect(received).toEqual([{ type: 'link:deleted', payload: { id: created.id } }]);
    expect((await service.getAllLinks()).links).toHaveLength(0);
    await expect(service.removeLink(created.id)).rejects.toThrow(NotFoundError);
  });
});
