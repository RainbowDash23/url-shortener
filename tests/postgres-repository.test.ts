import { describe, expect, it, vi } from 'vitest';
import {
  PostgresLinksRepository,
  isUniqueConstraintError,
  type PostgresQueryClient,
} from '@/lib/postgres-repository';

function createMockClient() {
  return {
    query: vi.fn<PostgresQueryClient['query']>(),
  };
}

describe('PostgresLinksRepository', () => {
  it('initializes schema once with owner_id index and lists links strictly by owner_id', async () => {
    const client = createMockClient();
    client.query
      .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // schema DDL
      .mockResolvedValueOnce({
        rows: [
          {
            id: '12',
            slug: 'lioshort-demo',
            target_url: 'https://vercel.com/docs',
            clicks: 4,
            created_at: new Date('2026-12-07T18:00:00.000Z'),
            last_click_at: new Date('2026-12-07T18:10:00.000Z'),
          },
        ],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const repo = new PostgresLinksRepository(client);
    const first = await repo.listByOwner('owner-hash-1');
    const second = await repo.listByOwner('owner-hash-2');

    expect(first).toEqual([
      {
        id: 12,
        slug: 'lioshort-demo',
        targetUrl: 'https://vercel.com/docs',
        clicks: 4,
        createdAt: '2026-12-07T18:00:00.000Z',
        lastClickAt: '2026-12-07T18:10:00.000Z',
      },
    ]);
    expect(second).toEqual([]);
    expect(client.query).toHaveBeenCalledTimes(3);
    expect(client.query.mock.calls[0][0]).toContain('ADD COLUMN IF NOT EXISTS owner_id TEXT');
    expect(client.query.mock.calls[1][0]).toContain('WHERE owner_id = $1');
    expect(client.query.mock.calls[1][1]).toEqual(['owner-hash-1']);
  });

  it('uses parameterized queries for owner-scoped insert, public click increment, and owner-scoped delete', async () => {
    const client = createMockClient();
    client.query
      .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // DDL
      .mockResolvedValueOnce({
        rows: [
          {
            id: 5,
            slug: 'Docs',
            target_url: 'https://nextjs.org',
            clicks: 0,
            created_at: '2026-12-07T18:00:00.000Z',
            last_click_at: null,
          },
        ],
        rowCount: 1,
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 5,
            owner_id: 'owner-hash-1',
            slug: 'Docs',
            target_url: 'https://nextjs.org',
            clicks: 1,
            created_at: '2026-12-07T18:00:00.000Z',
            last_click_at: '2026-12-07T18:05:00.000Z',
          },
        ],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const repo = new PostgresLinksRepository(client);

    const inserted = await repo.insert({
      ownerId: 'owner-hash-1',
      slug: 'Docs',
      targetUrl: 'https://nextjs.org',
    });
    expect(inserted.id).toBe(5);
    expect(client.query.mock.calls[1][1]).toEqual(['owner-hash-1', 'Docs', 'https://nextjs.org']);

    const clicked = await repo.incrementClickBySlug('docs');
    expect(clicked?.link.clicks).toBe(1);
    expect(clicked?.ownerId).toBe('owner-hash-1');
    expect(client.query.mock.calls[2][0]).toContain('LOWER(slug) = LOWER($1)');

    expect(await repo.deleteByIdForOwner(5, 'owner-hash-1')).toBe(true);
    expect(client.query.mock.calls[3][0]).toContain('WHERE id = $1 AND owner_id = $2');
    expect(client.query.mock.calls[3][1]).toEqual([5, 'owner-hash-1']);
    expect(await repo.deleteByIdForOwner(5, 'other-owner')).toBe(false);
  });

  it('detects PostgreSQL unique_violation error code 23505', () => {
    const pgErr = Object.assign(new Error('duplicate key value violates unique constraint'), {
      code: '23505',
    });
    expect(isUniqueConstraintError(pgErr)).toBe(true);
    expect(isUniqueConstraintError(new Error('connection timeout'))).toBe(false);
  });
});
