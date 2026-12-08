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
  it('initializes schema once and lists links ordered newest first with ISO timestamps', async () => {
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
      .mockResolvedValueOnce({ rows: [], rowCount: 0 }); // second listAll without re-running DDL

    const repo = new PostgresLinksRepository(client);
    const first = await repo.listAll();
    const second = await repo.listAll();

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
    // 1 DDL + 2 SELECT calls = 3 total
    expect(client.query).toHaveBeenCalledTimes(3);
    expect(client.query.mock.calls[0][0]).toContain('CREATE TABLE IF NOT EXISTS links');
    expect(client.query.mock.calls[0][0]).toContain('LOWER(slug)');
  });

  it('uses parameterized queries for insert, case-insensitive click increment, and delete', async () => {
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

    const inserted = await repo.insert({ slug: 'Docs', targetUrl: 'https://nextjs.org' });
    expect(inserted.id).toBe(5);
    expect(client.query.mock.calls[1][1]).toEqual(['Docs', 'https://nextjs.org']);

    const clicked = await repo.incrementClickBySlug('docs');
    expect(clicked?.clicks).toBe(1);
    expect(client.query.mock.calls[2][0]).toContain('LOWER(slug) = LOWER($1)');
    expect(client.query.mock.calls[2][1]).toEqual(['docs']);

    expect(await repo.deleteById(5)).toBe(true);
    expect(await repo.deleteById(999)).toBe(false);
  });

  it('detects PostgreSQL unique_violation error code 23505', () => {
    const pgErr = Object.assign(new Error('duplicate key value violates unique constraint'), {
      code: '23505',
    });
    expect(isUniqueConstraintError(pgErr)).toBe(true);
    expect(isUniqueConstraintError(new Error('connection timeout'))).toBe(false);
  });
});
